import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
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
    const target = folder();
    const path = (job) => join(target, job.id + ".mp4");
    await pullBackup(
      store,
      secret,
      email,
      "",
      profiles({}),
      { jobs: [] },
      path,
      (job, bytes) => writeFileSync(path(job), bytes),
    );
    return (id) =>
      existsSync(path({ id })) ? readFileSync(path({ id }), "utf8") : null;
  };
  return { store, state, accounts, clipPath, clipUploads, restore, folder };
}

test("restoring a session keeps every provider account and selection", async (t) => {
  const { store, state, accounts, clipPath } = await setup(t);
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
  const restored = await pullSession(store, connected, state, clipPath, () => {});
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
