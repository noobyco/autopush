import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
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

function profilePhoto(data) {
  const photo = data?.photo;
  return typeof photo === "string" && photo.length <= 128000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo) ? photo : null;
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

function mergeChats(...lists) {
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

function mergeSaved(local = [], remote = []) {
  return [
    ...new Set([...local, ...remote].filter((p) => typeof p === "string")),
  ].slice(0, 100);
}

function openClip(bytes, secret, job) {
  if (!isEncryptedClip(bytes)) {
    // Backups made before videos were encrypted.
    return bytes;
  }
  try {
    return decryptClip(bytes, secret, job.id);
  } catch {
    // One unreadable video must not block restoring the rest of the library.
    console.warn("Could not decrypt backed-up video " + job.id);
    return null;
  }
}

async function attachClips(store, email, jobs, clipPath, writeClip, secret) {
  const next = mergeJobs([], jobs);
  const known = new Set(next.map((job) => job.id));
  const listed = store.files ? await store.files(clipPrefix(email)) : [];
  for (const file of listed) {
    const id = jobIdFromClip(file);
    if (!id || known.has(id)) continue;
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
  for (const job of next) {
    if (!job.local) continue;
    const file = clipPath(job);
    if (existsSync(file)) continue;
    const listedId = listed.find(
      (item) => jobIdFromClip(item) === job.id,
    )?.customId;
    const bytes =
      (await store.get(clipKey(email, job.id))) ||
      (listedId ? await store.get(listedId) : null);
    const clip = bytes && openClip(bytes, secret, job);
    if (clip) {
      writeClip(job, clip);
    }
  }
  return { jobs: next };
}

async function finishRestore(
  store,
  data,
  cloud,
  accounts,
  state,
  clipPath,
  writeClip,
) {
  await saveWrap(store, cloud.email, Buffer.from(cloud.dek, "base64"));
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
  const attached = await attachClips(
    store,
    cloud.email,
    mergeJobs(state.jobs, data.jobs || []),
    clipPath,
    writeClip,
    secret,
  );
  const clipChats =
    (data.chats || []).length || (state.chats || []).length
      ? []
      : attached.jobs
          .filter((job) => job.local)
          .map((job) => ({
            id: job.chatId || job.id,
            title: (job.prompt || job.title || "Restored video").slice(0, 80),
            updated: job.created || Date.now(),
          }));
  return {
    accounts: restored,
    chats: mergeChats(clipChats, state.chats, data.chats),
    saved: mergeSaved(state.saved, data.saved),
    activeChat: data.activeChat || state.activeChat || "legacy",
    jobs: attached.jobs,
  };
}

export async function pushBackup(store, accounts, state, clipPath) {
  const session = sessionFrom(accounts.cloud);
  if (!store.ready || !session) return;
  const email = session.email;
  const id = vaultKey(email);
  const latest = await store.get(id);
  const current = latest ? unpackVaultWithKey(latest, session.key).data : {};
  // An older device must not overwrite a photo changed on another computer.
  const photo = profilePhoto(latest ? current : accounts.cloud);
  const secret =
    clipSecret(current) || clipSecret(accounts.cloud) || randomBytes(32);
  // Capture now: signing out clears the live state while uploads are running.
  const local = state.jobs.filter((job) => job.local);
  const snapshot = {
    ...snapshotVault(accounts, state),
    photo,
    clipSecret: secret.toString("base64"),
  };
  const recorded = new Set(
    Array.isArray(current.encryptedClips) ? current.encryptedClips : [],
  );
  const listed =
    recorded.size && store.files ? await store.files(clipPrefix(email)) : [];
  // Clips never change, so one that is recorded and still stored can be skipped.
  const uploaded = new Set(
    [...recorded].filter((jobId) =>
      listed.some(
        (file) =>
          jobIdFromClip(file) === jobId ||
          file.customId?.startsWith(clipKey(email, jobId)),
      ),
    ),
  );
  const putVault = () =>
    store.put(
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
  for (const job of local) {
    const file = clipPath(job);
    if (uploaded.has(job.id) || !existsSync(file)) {
      continue;
    }
    await store.put(
      clipKey(email, job.id),
      encryptClip(readFileSync(file), secret, job.id),
      job.id + ".mp4",
      "video/mp4",
    );
    uploaded.add(job.id);
    // Record progress so an interrupted backup does not start over.
    await putVault();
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
  clipPath,
  writeClip,
  token = "",
) {
  const address = normalizeEmail(email);
  const blob = await store.get(vaultKey(address));
  if (!blob)
    throw Error(
      "No AutoPush backup found for that email. Create an AutoPush account first.",
    );
  const { data, salt, key } = unpackVault(blob, requirePassword(password));
  return finishRestore(
    store,
    data,
    sessionRecord(
      address,
      displayName(data.name || name, address),
      salt,
      key,
      token,
    ),
    accounts,
    state,
    clipPath,
    writeClip,
  );
}

export async function pullSession(store, accounts, state, clipPath, writeClip) {
  const session = sessionFrom(accounts.cloud);
  if (!store.ready || !session) return null;
  const blob = await store.get(vaultKey(session.email));
  let data = {
    name: session.name,
    chats: state.chats || [],
    saved: state.saved || [],
    activeChat: state.activeChat || "legacy",
    accounts: { grok: [], youtube: [] },
    jobs: state.jobs || [],
  };
  if (blob) data = unpackVaultWithKey(blob, session.key).data;
  return finishRestore(
    store,
    data,
    sessionRecord(
      session.email,
      session.name,
      session.salt,
      session.key,
      session.token,
    ),
    accounts,
    state,
    clipPath,
    writeClip,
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
