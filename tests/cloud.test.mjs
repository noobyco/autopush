import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packVault, unpackVault, normalizeEmail } from "../desktop/crypto.mjs";
import { completeReset, requestReset } from "../desktop/recovery.mjs";
import {
  createStore,
  vaultKey,
  clipKey,
  ownerId,
  uploadName,
} from "../desktop/cloud.mjs";
import {
  createBackup,
  fetchClip,
  pullBackup,
  pushBackup,
} from "../desktop/backup.mjs";
import { grokProfile, profiles } from "../desktop/accounts.mjs";

test("UploadThing file names group each account under a folder", () => {
  const email = "folder@example.com";
  const owner = ownerId(email);
  const job = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  assert.equal(uploadName(vaultKey(email)), "autopush/" + owner + "/vault.bin");
  assert.equal(
    uploadName(clipKey(email, job), job + ".mp4"),
    "autopush/" + owner + "/clips/" + job + ".mp4",
  );
});

test("wrong password cannot open an AutoPush vault", () => {
  const blob = packVault({ email: "a@b.co", saved: ["hi"] }, "correct-horse");
  assert.equal(unpackVault(blob, "correct-horse").data.saved[0], "hi");
  assert.throws(() => unpackVault(blob, "wrong-password"), /Wrong password/);
});

test("directory cloud restores chats, prompts, accounts and clips", async () => {
  const root = mkdtempSync(join(tmpdir(), "ap-cloud-"));
  const clips = mkdtempSync(join(tmpdir(), "ap-clips-"));
  const store = createStore({ dir: root });
  const accounts = profiles({
    grok: [grokProfile("xai-personal-key", "Studio")],
    grokId: grokProfile("xai-personal-key", "Studio").id,
  });
  const job = {
    id: "11111111-2222-3333-4444-555555555555",
    created: 2,
    prompt: "A lantern over snow",
    state: "Ready",
    local: true,
    model: "grok-imagine-video-1.5",
    title: "Lantern",
  };
  writeFileSync(join(clips, job.id + ".mp4"), "mp4-bytes");
  const state = {
    jobs: [job],
    chats: [{ id: "c1", title: "Lantern", updated: 2 }],
    saved: ["A lantern over snow"],
    activeChat: "c1",
  };
  const cloud = await createBackup(
    store,
    "super-secret",
    "Md@Example.com",
    "Md Moinuddin",
    accounts,
    state,
  );
  assert.equal(cloud.email, "md@example.com");
  assert.ok(await store.get(vaultKey(cloud.email)));
  await pushBackup(store, { ...accounts, cloud }, state, (j) =>
    join(clips, j.id + ".mp4"),
  );
  assert.ok(await store.get(clipKey(cloud.email, job.id)));
  const restored = await pullBackup(
    store,
    "super-secret",
    "md@example.com",
    "",
    profiles({}),
    { jobs: [] },
  );
  assert.equal(restored.accounts.cloud.name, "Md Moinuddin");
  assert.equal(restored.saved[0], "A lantern over snow");
  assert.equal(restored.chats[0].title, "Lantern");
  assert.equal(restored.accounts.grok.length, 0);
  assert.equal(restored.jobs[0].id, job.id);
  assert.equal(restored.jobs[0].local, true);
  const clip = await fetchClip(
    store,
    restored.accounts.cloud,
    job.id,
    restored.clips.get(job.id),
  );
  assert.equal(clip.toString(), "mp4-bytes");
  const vault = unpackVault(
    await store.get(vaultKey(cloud.email)),
    "super-secret",
  );
  assert.deepEqual(vault.data.accounts.grok, []);
  assert.ok(!JSON.stringify(vault.data).includes("xai-personal-key"));
  const kept = await pullBackup(
    store,
    "super-secret",
    "md@example.com",
    "",
    accounts,
    { jobs: [] },
  );
  assert.equal(kept.accounts.grok[0].key, "xai-personal-key");
  assert.throws(() => normalizeEmail("not-mail"), /valid email/);
  rmSync(root, { recursive: true });
  rmSync(clips, { recursive: true });
});

test("forgot password emails a code then a notice, old password stops working", async () => {
  const root = mkdtempSync(join(tmpdir(), "ap-reset-"));
  const inbox = mkdtempSync(join(tmpdir(), "ap-mail-"));
  process.env.AUTOPUSH_MAIL_DIR = inbox;
  const store = createStore({ dir: root });
  await createBackup(
    store,
    "old-password",
    "reset@example.com",
    "Reset User",
    profiles({}),
    { jobs: [], chats: [], saved: ["keep me"] },
  );
  await requestReset(store, "reset@example.com");
  const first = readdirSync(inbox)
    .map((name) => readFileSync(join(inbox, name), "utf8"))
    .sort((a, b) => a.length - b.length)
    .at(-1);
  const code = first.match(/reset code: ([a-z0-9]+)/i)[1];
  await completeReset(store, "reset@example.com", code, "brand-new-pass");
  const mails = readdirSync(inbox).map((name) =>
    readFileSync(join(inbox, name), "utf8"),
  );
  assert.equal(mails.length, 2);
  assert.ok(mails.some((m) => m.includes("Your AutoPush password was updated")));
  assert.ok(mails.every((m) => !m.includes("brand-new-pass")));
  const vault = await store.get(vaultKey("reset@example.com"));
  assert.equal(unpackVault(vault, "brand-new-pass").data.saved[0], "keep me");
  assert.throws(() => unpackVault(vault, "old-password"), /Wrong password/);
  rmSync(root, { recursive: true });
  rmSync(inbox, { recursive: true });
  delete process.env.AUTOPUSH_MAIL_DIR;
});

test("cloud restore keeps Grok and YouTube credentials off UploadThing", async () => {
  const root = mkdtempSync(join(tmpdir(), "ap-noleak-"));
  const store = createStore({ dir: root });
  const email = "noleak@example.com";
  const packed = packVault(
    {
      v: 1,
      email,
      name: "Old",
      saved: [],
      chats: [],
      accounts: {
        grok: [grokProfile("leaked-key", "Leak")],
        youtube: [{ id: "yt", refresh: "secret-token", name: "Channel" }],
      },
      jobs: [],
    },
    "super-secret",
  );
  await store.put(vaultKey(email), packed);
  const restored = await pullBackup(
    store,
    "super-secret",
    email,
    "",
    profiles({}),
    { jobs: [] },
  );
  assert.equal(restored.accounts.grok.length, 0);
  assert.equal(restored.accounts.youtube.length, 0);
  rmSync(root, { recursive: true });
});

test("sign-in restores videos that still exist in cloud storage", async () => {
  const root = mkdtempSync(join(tmpdir(), "ap-orphan-"));
  const store = createStore({ dir: root });
  const email = "clips@example.com";
  const job = {
    id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    created: 9,
    prompt: "A lantern over snow",
    title: "Lantern",
    state: "Ready",
    local: true,
    model: "grok-imagine-video-1.5",
  };
  await createBackup(store, "super-secret", email, "Clips", profiles({}), {
    jobs: [],
    chats: [],
    saved: [],
  });
  await store.put(
    clipKey(email, job.id),
    Buffer.from("mp4-bytes"),
    job.id + ".mp4",
  );
  const restored = await pullBackup(
    store,
    "super-secret",
    email,
    "",
    profiles({}),
    { jobs: [] },
  );
  assert.equal(restored.jobs[0].id, job.id);
  assert.equal(restored.jobs[0].local, true);
  const { cloud } = restored.accounts;
  const listedId = restored.clips.get(job.id);
  const clip = await fetchClip(store, cloud, job.id, listedId);
  assert.equal(clip.toString(), "mp4-bytes");
  // Storage can keep a clip under a longer ID than the usual one.
  await store.remove(clipKey(email, job.id));
  assert.equal(await fetchClip(store, cloud, job.id, listedId), null);
  const longId = clipKey(email, job.id) + "-copy";
  await store.put(longId, Buffer.from("mp4-bytes"), job.id + ".mp4");
  const copy = await fetchClip(store, cloud, job.id, longId);
  assert.equal(copy.toString(), "mp4-bytes");
  rmSync(root, { recursive: true });
});
