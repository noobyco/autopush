import { randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import {
  clipKey,
  clipPrefix,
  jobIdFromClip,
  jobPayload,
  mergeJobs,
  vaultKey,
} from "./cloud.mjs";
import { saveWrap } from "./recovery.mjs";
import {
  CLIP_OVERHEAD,
  decryptClip,
  displayName,
  encryptClip,
  isEncryptedClip,
  normalizeEmail,
  packVault,
  packWithKey,
  requirePassword,
  unpackVault,
  unpackVaultWithKey,
} from "./crypto.mjs";
import { profiles } from "./accounts.mjs";
import {
  isActive,
  profilePhoto,
  UNFINISHED,
  vaultLibrary,
} from "./library.mjs";
import {
  clearDeletion,
  createStorage,
  hasRoom,
  isUnsaved,
  keepWaiting,
  pendingDeletions,
} from "./storage.mjs";

export function sessionFrom(cloud) {
  if (!cloud?.email || !cloud.salt || !cloud.dek) return null;
  return {
    email: cloud.email,
    name: cloud.name,
    salt: Buffer.from(cloud.salt, "base64"),
    key: Buffer.from(cloud.dek, "base64"),
    token: cloud.token || "",
  };
}

export function sessionRecord(email, name, salt, key, token = "") {
  return {
    email,
    name,
    salt: Buffer.from(salt).toString("base64"),
    dek: Buffer.from(key).toString("base64"),
    ...(token ? { token } : {}),
  };
}

// Videos use their own random key, kept inside the encrypted vault. A password
// reset replaces the vault key, so clips must not depend on it directly.
function clipSecret(data) {
  const key = Buffer.from(String(data?.clipSecret || ""), "base64");
  return key.length === 32 ? key : null;
}

// Change only the profile in the latest encrypted vault. No video re-upload.
export async function saveProfilePhoto(store, cloud, photo) {
  const session = sessionFrom(cloud);
  if (!store.ready || !session) throw Error("Sign in to update your profile.");
  const id = vaultKey(session.email);
  const { data } = unpackVaultWithKey(await store.get(id), session.key);
  if (photo && !profilePhoto({ photo })) throw Error("Invalid profile photo.");
  data.photo = photo;
  await store.put(id, packWithKey(data, session.salt, session.key),
    "autopush.vault", "application/octet-stream");
}

function snapshotVault(accounts, state) {
  return {
    v: 1,
    email: accounts.cloud.email,
    name: accounts.cloud.name,
    saved: state.saved || [],
    chats: state.chats || [],
    activeChat: state.activeChat || "legacy",
    accounts: { grok: [], youtube: [] },
    jobs: jobPayload(state.jobs),
  };
}

export function mergeChats(...lists) {
  const map = new Map();
  for (const list of lists) {
    for (const chat of list || []) {
      if (!chat?.id) continue;
      const previous = map.get(chat.id);
      if (!previous || (chat.updated || 0) >= (previous.updated || 0))
        map.set(chat.id, chat);
    }
  }
  return [...map.values()];
}

export function mergeSaved(local = [], remote = []) {
  return [
    ...new Set([...local, ...remote].filter((p) => typeof p === "string")),
  ].slice(0, 100);
}

function isListed(listed, email, jobId) {
  return listed.some(
    (file) =>
      jobIdFromClip(file) === jobId ||
      file.customId?.startsWith(clipKey(email, jobId)),
  );
}

// Clips recorded in the vault that are still stored. A listed clip that is not
// recorded may be unencrypted, or encrypted with a key that was lost.
function backedUpClips(data, listed, email) {
  return new Set(
    data.encryptedClips.filter((jobId) => isListed(listed, email, jobId)),
  );
}

function openClip(bytes, secret, jobId, encrypted) {
  if (!isEncryptedClip(bytes)) {
    if (encrypted) {
      console.warn("Backed-up video is not the encrypted one: " + jobId);
      return null;
    }
    // Backups made before videos were encrypted.
    return bytes;
  }
  try {
    return decryptClip(bytes, secret, jobId);
  } catch {
    // One unreadable video must not block restoring the rest of the library.
    console.warn("Could not decrypt backed-up video " + jobId);
    return null;
  }
}

// Download and decrypt one video. Returns null if the cloud has no usable copy.
// `encrypted` says that the vault recorded this video as encrypted.
export async function fetchClip(
  store,
  cloud,
  jobId,
  listedId,
  encrypted = false,
) {
  const bytes =
    (await store.get(clipKey(cloud.email, jobId))) ||
    (listedId ? await store.get(listedId) : null);
  return bytes ? openClip(bytes, clipSecret(cloud), jobId, encrypted) : null;
}

// The library as it was when a restore began. Jobs are edited in place, so they
// are kept as text.
function captureLibrary(state) {
  return {
    chats: [...(state.chats || [])],
    jobs: new Map(state.jobs.map((job) => [job.id, JSON.stringify(job)])),
  };
}

function sameChat(a, b) {
  const content = (chat) =>
    JSON.parse(JSON.stringify({ ...chat, updated: undefined }));
  return isDeepStrictEqual(content(a), content(b));
}

// Renaming or archiving keeps `updated`, and opening a chat changes only
// `updated`, so compare the content to find what was edited during the restore.
function mergeLiveChats(chats, remote, before) {
  const started = new Map(before.chats.map((chat) => [chat?.id, chat]));
  const untouched = [];
  const edited = [];
  for (const chat of chats || []) {
    if (!chat?.id) {
      continue;
    }
    const previous = started.get(chat.id);
    if (previous && sameChat(chat, previous)) {
      untouched.push(previous);
    } else {
      edited.push(chat);
    }
  }
  return mergeChats(untouched, remote, edited);
}

// The vault copy has no request or upload session and can be older than this
// computer, so it must not replace work that is unfinished or further along.
function keepsLocalJob(local, remote, before) {
  const ahead = (a, b) => (a.local && !b.local) || (a.video && !b.video);
  const resumable = (job) => job.session || (job.request && !job.local);
  if (
    ["Generating", "Uploading"].includes(local.state) ||
    before.jobs.get(local.id) !== JSON.stringify(local)
  ) {
    return true;
  }
  if (ahead(remote, local)) {
    return false;
  }
  return !!(
    ahead(local, remote) ||
    isActive(local) ||
    resumable(local) ||
    remote.error === UNFINISHED
  );
}

function mergeLiveJobs(jobs, remote, listed, before, deletions) {
  const live = new Map(jobs.map((job) => [job.id, job]));
  const deleted = (id) =>
    deletions.includes(id) || (before.jobs.has(id) && !live.has(id));
  const next = mergeJobs(
    jobs,
    remote.filter((job) => {
      const local = live.get(job.id);
      return local
        ? !keepsLocalJob(local, job, before)
        : !deleted(job.id);
    }),
  );
  const known = new Set(next.map((job) => job.id));
  for (const file of listed) {
    const id = jobIdFromClip(file);
    if (!id || known.has(id) || deleted(id)) continue;
    known.add(id);
    next.push({
      id,
      created: file.uploadedAt || Date.now(),
      prompt: "Restored from AutoPush backup",
      title: "Restored video",
      state: "Ready",
      local: true,
      model: "grok-imagine-video-1.5",
      chatId: id,
    });
  }
  return next;
}

async function finishRestore(
  store,
  data,
  cloud,
  accounts,
  state,
  before,
  keepActiveChat = false,
) {
  await saveWrap(store, cloud.email, Buffer.from(cloud.dek, "base64"));
  const listed = store.files ? await store.files(clipPrefix(cloud.email)) : [];
  // No awaits below: the live state must not change while it is merged.
  const secret =
    clipSecret(data) ||
    (accounts.cloud?.email === cloud.email ? clipSecret(accounts.cloud) : null);
  // Spread every provider so new ones are never dropped by a restore.
  const restored = profiles({
    ...accounts,
    cloud: {
      ...cloud,
      photo: profilePhoto(data),
      ...(secret ? { clipSecret: secret.toString("base64") } : {}),
    },
  });
  const jobs = mergeLiveJobs(
    state.jobs,
    data.jobs,
    listed,
    before,
    pendingDeletions(state, cloud.email),
  );
  const clipChats =
    data.chats.length || (state.chats || []).length
      ? []
      : jobs
          .filter((job) => job.local)
          .map((job) => ({
            id: job.chatId || job.id,
            title: (job.prompt || job.title || "Restored video").slice(0, 80),
            updated: job.created || Date.now(),
          }));
  const localActive =
    (state.activeChat && state.activeChat !== "legacy") ||
    (state.chats || []).some((chat) => chat?.id === "legacy")
      ? state.activeChat || "legacy"
      : null;
  const clips = new Map();
  for (const file of listed) {
    const id = jobIdFromClip(file);
    if (id && !clips.has(id)) {
      clips.set(id, file.customId);
    }
  }
  return {
    accounts: restored,
    chats: mergeChats(
      clipChats,
      mergeLiveChats(state.chats, data.chats, before),
    ),
    saved: mergeSaved(state.saved, data.saved),
    activeChat:
      (keepActiveChat && localActive) ||
      data.activeChat ||
      state.activeChat ||
      "legacy",
    jobs,
    // Stored file IDs by job ID, for fetchClip.
    clips,
    encryptedClips: new Set(data.encryptedClips),
    backedUp: backedUpClips(data, listed, cloud.email),
  };
}

export async function pushBackup(
  store,
  accounts,
  state,
  clipPath,
  storage = createStorage(),
) {
  const session = sessionFrom(accounts.cloud);
  if (!store.ready || !session) return;
  const email = session.email;
  const id = vaultKey(email);
  const latest = await store.get(id);
  const current = vaultLibrary(
    latest && unpackVaultWithKey(latest, session.key).data,
  );
  // An older device must not overwrite a photo changed on another computer.
  const photo = profilePhoto(latest ? current : accounts.cloud);
  const secret =
    clipSecret(current) || clipSecret(accounts.cloud) || randomBytes(32);
  // Capture now: signing out clears the live state while uploads are running.
  const local = state.jobs.filter((job) => job.local);
  const deletions = pendingDeletions(state, email);
  const snapshot = {
    ...snapshotVault(accounts, state),
    photo,
    clipSecret: secret.toString("base64"),
  };
  const listed =
    (current.encryptedClips.length || local.length) && store.files
      ? await store.files(clipPrefix(email))
      : [];
  // Clips never change, so one that is recorded and still stored can be skipped.
  const uploaded = backedUpClips(current, listed, email);
  storage.backedUp = uploaded;
  const put = async (...object) => {
    storage.usage = (await store.put(...object)) || storage.usage;
  };
  const putVault = () =>
    put(
      id,
      packWithKey(
        { ...snapshot, encryptedClips: [...uploaded] },
        session.salt,
        session.key,
      ),
      "autopush.vault",
      "application/octet-stream",
    );
  // The key must be stored before any clip that needs it.
  await putVault();
  await saveWrap(store, email, session.key);
  // Only now that the vault no longer lists these jobs can they be forgotten.
  let deletionError;
  for (const jobId of deletions) {
    try {
      await store.remove(clipKey(email, jobId));
      uploaded.delete(jobId);
      clearDeletion(state, email, jobId);
    } catch (error) {
      deletionError = error;
    }
  }
  if (deletions.length && store.usage) {
    storage.usage = (await store.usage().catch(() => null)) || storage.usage;
  }
  for (const job of local) {
    if (!isUnsaved(storage, job, clipPath)) {
      continue;
    }
    const file = clipPath(job);
    // Replacing the unencrypted copy of an older version only adds the overhead.
    const added =
      CLIP_OVERHEAD +
      (isListed(listed, email, job.id) ? 0 : statSync(file).size);
    if (!hasRoom(storage, job.id, added)) {
      keepWaiting(storage, job.id);
      continue;
    }
    try {
      await put(
        clipKey(email, job.id),
        encryptClip(readFileSync(file), secret, job.id),
        job.id + ".mp4",
        "video/mp4",
      );
    } catch (error) {
      if (error.code !== "STORAGE_FULL") {
        throw error;
      }
      storage.usage = error.usage || storage.usage;
      keepWaiting(storage, job.id);
      continue;
    }
    uploaded.add(job.id);
    storage.waiting.delete(job.id);
    // Record progress so an interrupted backup does not start over.
    await putVault();
  }
  if (deletionError) {
    throw deletionError;
  }
  return { photo, clipSecret: snapshot.clipSecret };
}

export async function pullBackup(
  store,
  password,
  email,
  name,
  accounts,
  state,
  token = "",
  vault = null,
) {
  const address = normalizeEmail(email);
  const before = captureLibrary(state);
  const blob = vault || (await store.get(vaultKey(address)));
  if (!blob)
    throw Error(
      "No AutoPush backup found for that email. Create an AutoPush account first.",
    );
  const { data, salt, key } = unpackVault(blob, requirePassword(password));
  const library = vaultLibrary(data);
  return finishRestore(
    store,
    library,
    sessionRecord(
      address,
      displayName(library.name || name, address),
      salt,
      key,
      token,
    ),
    accounts,
    state,
    before,
  );
}

export async function pullSession(store, accounts, state) {
  const session = sessionFrom(accounts.cloud);
  if (!store.ready || !session) return null;
  const before = captureLibrary(state);
  const blob = await store.get(vaultKey(session.email));
  return finishRestore(
    store,
    vaultLibrary(blob && unpackVaultWithKey(blob, session.key).data),
    sessionRecord(
      session.email,
      session.name,
      session.salt,
      session.key,
      session.token,
    ),
    accounts,
    state,
    before,
    true,
  );
}

export async function createBackup(
  store,
  password,
  email,
  name,
  accounts,
  state,
) {
  const address = normalizeEmail(email);
  if (await store.get(vaultKey(address)))
    throw Error("That email already has an AutoPush account. Sign in instead.");
  const packed = packVault(
    {
      v: 1,
      email: address,
      name: displayName(name, address),
      saved: state.saved || [],
      chats: state.chats || [],
      activeChat: state.activeChat || "legacy",
      accounts: { grok: [], youtube: [] },
      jobs: jobPayload(state.jobs),
    },
    requirePassword(password),
  );
  await store.put(
    vaultKey(address),
    packed,
    "autopush.vault",
    "application/octet-stream",
  );
  const { salt, key } = unpackVault(packed, password);
  await saveWrap(store, address, key);
  return sessionRecord(address, displayName(name, address), salt, key);
}
