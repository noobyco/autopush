import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { apiProfile, grokProfile, profiles } from "../desktop/accounts.mjs";
import {
  createBackup,
  fetchClip,
  pullBackup,
  pullSession,
  pushBackup,
} from "../desktop/backup.mjs";
import { clipKey, createStore, vaultKey } from "../desktop/cloud.mjs";
import {
  isEncryptedClip,
  packWithKey,
  unpackVaultWithKey,
} from "../desktop/crypto.mjs";
import { createDownloads } from "../desktop/downloads.mjs";
import { completeReset, requestReset } from "../desktop/recovery.mjs";
import {
  createSyncTimer,
  DRAFT_SYNC_DELAY,
  SYNC_DELAY,
  workspaceOutline,
} from "../desktop/sync-timer.mjs";

const email = "sync@example.com";
const password = "super-secret";
const jobA = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const jobB = "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const makeJob = (id) => ({
  id,
  created: 1,
  prompt: "Snow",
  title: "Snow",
  state: "Ready",
  local: true,
});

async function setup(t) {
  const folders = [];
  const folder = () => {
    const dir = mkdtempSync(join(tmpdir(), "ap-sync-"));
    folders.push(dir);
    return dir;
  };
  t.after(() =>
    folders.forEach((dir) => rmSync(dir, { recursive: true, force: true })),
  );
  const store = createStore({ dir: folder() });
  const clips = folder();
  const clipPath = (job) => join(clips, job.id + ".mp4");
  const state = { jobs: [makeJob(jobA)], chats: [], saved: [] };
  writeFileSync(clipPath({ id: jobA }), "video-a");
  const cloud = await createBackup(
    store,
    password,
    email,
    "Sync",
    profiles({}),
    state,
  );
  const accounts = { ...profiles({}), cloud };
  const uploads = [];
  const put = store.put;
  store.put = (id, ...rest) => {
    uploads.push(id);
    return put(id, ...rest);
  };
  const clipUploads = () =>
    uploads.splice(0).filter((id) => id.startsWith("ap-clip-"));
  const restore = async (secret = password) => {
    const { jobs, clips, encryptedClips, accounts } = await pullBackup(
      store,
      secret,
      email,
      "",
      profiles({}),
      { jobs: [] },
    );
    const videos = new Map();
    for (const { id } of jobs.filter((job) => job.local)) {
      const clip = await fetchClip(
        store,
        accounts.cloud,
        id,
        clips.get(id),
        encryptedClips.has(id),
      );
      videos.set(id, clip && clip.toString());
    }
    return (id) => videos.get(id);
  };
  return { store, state, accounts, clipPath, clipUploads, restore, folder };
}

test("restoring a session keeps every provider account and selection", async (t) => {
  const { store, state, accounts } = await setup(t);
  const connected = {
    ...accounts,
    ...profiles({
      grok: [grokProfile("xai-key", "Grok")],
      youtube: [{ id: "yt", name: "Channel", refresh: "token" }],
      synthesia: [
        apiProfile("syn-1", "synthesia"),
        apiProfile("syn-2", "synthesia"),
      ],
      ltx: [apiProfile("ltx-1", "ltx")],
      synthesiaId: apiProfile("syn-2", "synthesia").id,
    }),
    cloud: accounts.cloud,
  };
  const restored = await pullSession(store, connected, state);
  for (const field of [
    "grok",
    "youtube",
    "synthesia",
    "ltx",
    "grokId",
    "youtubeId",
    "synthesiaId",
    "ltxId",
  ]) {
    assert.deepEqual(restored.accounts[field], connected[field], field);
  }
});

test("clips are stored encrypted and restore to the original bytes", async (t) => {
  const { store, state, accounts, clipPath, restore } = await setup(t);
  await pushBackup(store, accounts, state, clipPath);
  const stored = await store.get(clipKey(email, jobA));
  assert.ok(isEncryptedClip(stored));
  assert.ok(!stored.includes("video-a"));
  assert.equal((await restore())(jobA), "video-a");
});

test("each clip uploads once, and again only if missing from storage", async (t) => {
  const { store, state, accounts, clipPath, clipUploads } = await setup(t);
  const push = () => pushBackup(store, accounts, state, clipPath);
  await push();
  assert.deepEqual(clipUploads(), [clipKey(email, jobA)]);
  await push();
  assert.deepEqual(clipUploads(), []);
  state.jobs.push(makeJob(jobB));
  writeFileSync(clipPath({ id: jobB }), "video-b");
  await push();
  assert.deepEqual(clipUploads(), [clipKey(email, jobB)]);
  await store.remove(clipKey(email, jobA));
  await push();
  assert.deepEqual(clipUploads(), [clipKey(email, jobA)]);
});

test("an interrupted backup resumes after the last finished clip", async (t) => {
  const { store, state, accounts, clipPath, clipUploads } = await setup(t);
  state.jobs.push(makeJob(jobB));
  writeFileSync(clipPath({ id: jobB }), "video-b");
  const put = store.put;
  store.put = async (id, ...rest) => {
    if (id === clipKey(email, jobB)) {
      throw Error("offline");
    }
    return put(id, ...rest);
  };
  await assert.rejects(pushBackup(store, accounts, state, clipPath), /offline/);
  store.put = put;
  clipUploads();
  await pushBackup(store, accounts, state, clipPath);
  assert.deepEqual(clipUploads(), [clipKey(email, jobB)]);
});

test("signing out during an upload does not empty the cloud vault", async (t) => {
  const { store, state, accounts, clipPath } = await setup(t);
  state.chats = [{ id: "c1", title: "Keep" }];
  const put = store.put;
  store.put = async (id, ...rest) => {
    if (id.startsWith("ap-clip-")) {
      state.jobs.splice(0);
      state.chats = [];
    }
    return put(id, ...rest);
  };
  await pushBackup(store, accounts, state, clipPath);
  const key = Buffer.from(accounts.cloud.dek, "base64");
  const { data } = unpackVaultWithKey(await store.get(vaultKey(email)), key);
  assert.equal(data.chats[0].title, "Keep");
  assert.equal(data.jobs.length, 1);
});

test("plain clips from older versions restore and are then encrypted", async (t) => {
  const { store, state, accounts, clipPath, restore } = await setup(t);
  await store.put(clipKey(email, jobA), Buffer.from("video-a"), jobA + ".mp4");
  assert.equal((await restore())(jobA), "video-a");
  await pushBackup(store, accounts, state, clipPath);
  assert.ok(isEncryptedClip(await store.get(clipKey(email, jobA))));
});

test("a plain clip is refused where the vault recorded an encrypted one", async (t) => {
  const { store, state, accounts, clipPath, restore } = await setup(t);
  state.jobs.push(makeJob(jobB));
  await pushBackup(store, accounts, state, clipPath);
  for (const id of [jobA, jobB]) {
    await store.put(clipKey(email, id), Buffer.from("swapped"), id + ".mp4");
  }
  const video = await restore();
  assert.equal(video(jobA), null);
  // Only jobA had a file here, so jobB can still be a clip of an old version.
  assert.equal(video(jobB), "swapped");
});

test("the clip key survives an older version rewriting the vault", async (t) => {
  const { store, state, accounts, clipPath, restore } = await setup(t);
  const pushed = await pushBackup(store, accounts, state, clipPath);
  const key = Buffer.from(accounts.cloud.dek, "base64");
  const { data, salt } = unpackVaultWithKey(
    await store.get(vaultKey(email)),
    key,
  );
  delete data.clipSecret;
  delete data.encryptedClips;
  await store.put(vaultKey(email), packWithKey(data, salt, key));
  assert.equal((await restore())(jobA), null);
  const cloud = { ...accounts.cloud, ...pushed };
  const next = await pushBackup(store, { ...accounts, cloud }, state, clipPath);
  assert.equal(next.clipSecret, pushed.clipSecret);
  assert.equal((await restore())(jobA), "video-a");
});

test("encrypted clips stay readable after a password reset", async (t) => {
  const { store, state, accounts, clipPath, restore, folder } = await setup(t);
  await pushBackup(store, accounts, state, clipPath);
  const inbox = folder();
  process.env.AUTOPUSH_MAIL_DIR = inbox;
  t.after(() => delete process.env.AUTOPUSH_MAIL_DIR);
  await requestReset(store, email);
  const code = readdirSync(inbox)
    .map((name) => readFileSync(join(inbox, name), "utf8"))
    .map((mail) => mail.match(/reset code: ([a-z0-9]+)/i)?.[1])
    .find(Boolean);
  await completeReset(store, email, code, "brand-new-pass");
  assert.equal((await restore("brand-new-pass"))(jobA), "video-a");
});

test("draft edits sync on a slow tick without delaying real changes", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let runs = 0;
  const timer = createSyncTimer(() => runs++);
  timer.schedule(DRAFT_SYNC_DELAY);
  t.mock.timers.tick(DRAFT_SYNC_DELAY - 1);
  timer.schedule(DRAFT_SYNC_DELAY);
  assert.equal(runs, 0);
  t.mock.timers.tick(1);
  assert.equal(runs, 1);
  timer.schedule(DRAFT_SYNC_DELAY);
  timer.schedule();
  timer.schedule(DRAFT_SYNC_DELAY);
  t.mock.timers.tick(SYNC_DELAY);
  assert.equal(runs, 2);
  assert.equal(timer.pending(), false);
});

test("only draft text and timestamps count as a draft edit", () => {
  const base = {
    chats: [{ id: "c1", title: "A", updated: 1, draft: { prompt: "a" } }],
    saved: [],
    activeChat: "c1",
  };
  const outline = workspaceOutline(base);
  const chat = base.chats[0];
  const edited = { ...chat, updated: 2, draft: { prompt: "b" } };
  assert.equal(workspaceOutline({ ...base, chats: [edited] }), outline);
  assert.notEqual(
    workspaceOutline({ ...base, chats: [{ ...chat, title: "B" }] }),
    outline,
  );
  assert.notEqual(workspaceOutline({ ...base, saved: ["x"] }), outline);
});

const chat = (id, title, updated = 5, more = {}) => ({
  id,
  title,
  updated,
  ...more,
});

// Store a vault holding this library, as another computer would.
async function putRemote({ store, accounts }, library) {
  const key = Buffer.from(accounts.cloud.dek, "base64");
  const blob = await store.get(vaultKey(email));
  const { data, salt } = unpackVaultWithKey(blob, key);
  await store.put(
    vaultKey(email),
    packWithKey({ ...data, ...library }, salt, key),
  );
}

// Run an edit while the restore waits for the network.
function editDuring(store, method, edit) {
  const original = store[method];
  store[method] = async (...args) => {
    const result = await original(...args);
    edit();
    return result;
  };
}

test("a restore returns without downloading any video", async (t) => {
  const { store, state, accounts, clipPath } = await setup(t);
  await pushBackup(store, accounts, state, clipPath);
  const reads = [];
  const get = store.get;
  store.get = (id) => {
    reads.push(id);
    return get(id);
  };
  let listings = 0;
  editDuring(store, "files", () => listings++);
  const signedIn = await pullBackup(store, password, email, "", profiles({}), {
    jobs: [],
  });
  const session = await pullSession(store, accounts, { jobs: [] });
  for (const restored of [signedIn, session]) {
    assert.equal(restored.jobs[0].local, true);
    assert.equal(restored.clips.get(jobA), clipKey(email, jobA));
  }
  assert.deepEqual(reads, [vaultKey(email), vaultKey(email)]);
  assert.equal(listings, 2);
});

test("sign-in uses a vault that was already downloaded", async (t) => {
  const { store, state, accounts, clipPath } = await setup(t);
  state.saved = ["Keep"];
  await pushBackup(store, accounts, state, clipPath);
  const vault = await store.get(vaultKey(email));
  store.get = async (id) => assert.fail("Unexpected download of " + id);
  const pull = (secret) =>
    pullBackup(
      store,
      secret,
      email,
      "",
      profiles({}),
      { jobs: [] },
      "session-token",
      Buffer.from(vault.toString("base64"), "base64"),
    );
  const restored = await pull(password);
  assert.deepEqual(restored.saved, ["Keep"]);
  assert.equal(restored.accounts.cloud.token, "session-token");
  await assert.rejects(pull("wrong-password"), /Wrong password/);
});

test("edits made while a restore runs are kept", async (t) => {
  for (const method of ["get", "files"]) {
    const context = await setup(t);
    const { store, accounts } = context;
    await putRemote(context, { chats: [chat("remote", "Remote", 9)] });
    const state = { jobs: [makeJob(jobA)], chats: [chat("c1", "Old")] };
    editDuring(store, method, () => {
      state.chats = [chat("c1", "New", 8), chat("c2", "Added", 8)];
      state.saved = ["Added"];
      state.jobs[0].title = "Changed";
      state.jobs.push(makeJob(jobB));
    });
    const restored = await pullSession(store, accounts, state);
    const titles = restored.chats.map((item) => item.title).sort();
    assert.deepEqual(titles, ["Added", "New", "Remote"], method);
    assert.deepEqual(restored.saved, ["Added"]);
    const title = (id) => restored.jobs.find((job) => job.id === id)?.title;
    assert.equal(title(jobA), "Changed");
    assert.equal(title(jobB), "Snow");
  }
});

test("a rename made during a restore wins, otherwise the cloud copy does", async (t) => {
  const context = await setup(t);
  const { store, accounts } = context;
  await putRemote(context, {
    chats: [
      chat("renamed", "Cloud"),
      chat("untouched", "Cloud"),
      chat("opened", "Cloud", 6),
      chat("older", "Cloud", 9),
    ],
  });
  const state = {
    jobs: [],
    chats: [
      chat("renamed", "Local"),
      chat("untouched", "Local"),
      chat("opened", "Local", 5, { draft: { prompt: "a", auto: false } }),
      chat("older", "Local"),
    ],
  };
  editDuring(store, "get", () => {
    state.chats = [
      chat("renamed", "Mine"),
      chat("untouched", "Local"),
      // Opening a chat saves the same draft with a new timestamp.
      chat("opened", "Local", 20, { draft: { auto: false, prompt: "a" } }),
      chat("older", "Mine", 6),
    ];
  });
  const restored = await pullSession(store, accounts, state);
  const title = (id) => restored.chats.find((item) => item.id === id).title;
  assert.equal(title("renamed"), "Mine");
  assert.equal(title("untouched"), "Cloud");
  assert.equal(title("opened"), "Cloud");
  assert.equal(title("older"), "Cloud");
});

test("a session restore keeps the open chat, sign-in follows the cloud", async (t) => {
  const context = await setup(t);
  const { store, accounts } = context;
  await putRemote(context, { activeChat: "remote" });
  const session = async (library) =>
    (await pullSession(store, accounts, { jobs: [], ...library })).activeChat;
  assert.equal(await session({ activeChat: "mine" }), "mine");
  assert.equal(await session({ activeChat: "legacy" }), "remote");
  assert.equal(await session({}), "remote");
  assert.equal(
    await session({ activeChat: "legacy", chats: [chat("legacy", "Old")] }),
    "legacy",
  );
  const signedIn = await pullBackup(store, password, email, "", profiles({}), {
    jobs: [],
    activeChat: "mine",
  });
  assert.equal(signedIn.activeChat, "remote");
});

test("a restore never replaces unfinished or newer local jobs", async (t) => {
  const context = await setup(t);
  const { store, accounts } = context;
  const cases = [
    // [local fields, remote fields, expected state]
    [{ state: "Queued", local: false, request: "r" }, { state: "Generating", local: false }, "Queued"],
    [{ state: "Generating", local: false }, { state: "Queued", local: false }, "Generating"],
    [{ state: "Ready" }, { state: "Generating", local: false }, "Ready"],
    [{ state: "Uploaded", video: "v" }, { state: "Uploading" }, "Uploaded"],
    [{ state: "Failed", local: false }, { state: "Generating", local: false }, "Failed"],
    [{ state: "Queued", local: false }, { state: "Ready" }, "Ready"],
    [{ state: "Ready" }, { state: "Uploaded", video: "v" }, "Uploaded"],
    [{ state: "Failed" }, { state: "Ready" }, "Ready"],
    [{ state: "Failed", local: false, request: "r" }, { state: "Failed", local: false }, "Failed"],
    [{ state: "Failed", session: "s" }, { state: "Ready" }, "Failed"],
    [{ state: "Failed", session: "s" }, { state: "Uploaded", video: "v" }, "Uploaded"],
    [{ state: "Failed", local: false, request: "r" }, { state: "Queued" }, "Failed", "stopped"],
  ];
  for (const [local, remote, expected, stopped] of cases) {
    await putRemote(context, { jobs: [{ ...makeJob(jobA), ...remote }] });
    const job = { ...makeJob(jobA), ...local };
    const { jobs } = await pullSession(store, accounts, { jobs: [job] });
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].state, expected, JSON.stringify([local, remote]));
    if (expected === local.state && !stopped) {
      // The worker keeps changing this object, so it must not be a copy.
      assert.equal(jobs[0], job);
    }
  }
});

test("a job deleted during a restore stays deleted", async (t) => {
  const { store, state, accounts, clipPath } = await setup(t);
  await pushBackup(store, accounts, state, clipPath);
  editDuring(store, "files", () => state.jobs.splice(0));
  assert.deepEqual((await pullSession(store, accounts, state)).jobs, []);
});

// Downloads whose requests finish only when the test says so.
function heldDownloads(needed) {
  const requests = [];
  const written = [];
  const errors = [];
  let changes = 0;
  const downloads = createDownloads({
    fetchClip: (id) =>
      new Promise((resolve, reject) => requests.push({ id, resolve, reject })),
    isNeeded: (id) => needed.has(id),
    write: (id) => {
      written.push(id);
      needed.delete(id);
    },
    onError: (error) => {
      errors.push(error.message);
      if (error.status === 401) {
        downloads.stop();
      }
    },
    onChange: () => changes++,
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return { downloads, requests, written, errors, settle, changes: () => changes };
}

test("videos download one at a time and a failure does not stop the rest", async () => {
  const held = heldDownloads(new Set(["a", "b", "c"]));
  const { downloads, requests, written, settle } = held;
  const run = downloads.start(["a", "b", "c"]);
  assert.equal(requests.length, 1);
  assert.equal(downloads.state("c"), "pending");
  requests[0].reject(Error("offline"));
  await settle();
  assert.equal(downloads.state("a"), "failed");
  assert.equal(requests.length, 2);
  requests[1].resolve(null);
  await settle();
  assert.equal(downloads.state("b"), "failed");
  requests[2].resolve("video");
  await run;
  assert.equal(downloads.state("c"), undefined);
  assert.deepEqual(written, ["c"]);
  assert.equal(held.changes(), 3);
});

test("no video is written after sign-out, a newer run or a deletion", async () => {
  const needed = new Set(["a", "b"]);
  const held = heldDownloads(needed);
  const { downloads, requests, written, errors, settle } = held;
  const signedOut = downloads.start(["a", "b"]);
  downloads.stop();
  requests[0].resolve("video");
  await signedOut;
  assert.equal(downloads.state("b"), undefined);
  const replaced = downloads.start(["a", "b"]);
  const latest = downloads.start(["a", "b"]);
  requests[1].reject(Object.assign(Error("old session"), { status: 401 }));
  await replaced;
  assert.deepEqual(errors, []);
  assert.deepEqual(written, []);
  needed.delete("a");
  requests[2].resolve("video");
  await settle();
  assert.deepEqual(written, []);
  assert.equal(downloads.state("a"), undefined);
  requests[3].reject(Object.assign(Error("expired"), { status: 401 }));
  await latest;
  assert.deepEqual(errors, ["expired"]);
  assert.equal(downloads.state("b"), undefined);
  assert.equal(requests.length, 4);
});
