import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { buffer } from "node:stream/consumers";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { profiles } from "../desktop/accounts.mjs";
import { createBackup, pullSession, pushBackup } from "../desktop/backup.mjs";
import { clipKey, remoteStore, vaultKey } from "../desktop/cloud.mjs";
import { isEncryptedClip, unpackVaultWithKey } from "../desktop/crypto.mjs";
import { createStorage, signOutLoss } from "../desktop/storage.mjs";
import {
  backupNote,
  fmtBytes,
  storageLevel,
} from "../src/storage-usage.ts";

const email = "storage@example.com";
const KB = 1024;
const MB = 1024 ** 2;
const jobId = (letter) => letter.repeat(8) + "-bbbb-4ccc-8ddd-eeeeeeeeeeee";

// The storage routes of the backend. `limit: null` acts like the version that
// was released before storage limits.
async function startBackend(t, limit) {
  const objects = new Map();
  const backend = { objects, limit, taken: 0, reserved: 0, clipUploads: [] };
  const usage = () => ({
    used: [...objects.values()].reduce(
      (sum, { bytes }) => sum + bytes.length,
      backend.taken,
    ),
    limit: backend.limit,
  });
  const routes = {
    PUT(id, bytes, name) {
      if (id.startsWith("ap-clip-")) {
        backend.clipUploads.push(id);
        backend.beforeClip?.();
        if (backend.broken) {
          return [500, { error: "Upload failed." }];
        }
        const { used } = usage();
        const replaced = objects.get(id)?.bytes.length || 0;
        const next = used - replaced + bytes.length + backend.reserved;
        if (backend.limit !== null && next > backend.limit) {
          const error = { error: "Storage full.", code: "STORAGE_FULL" };
          return [413, { ...error, ...usage() }];
        }
      }
      objects.set(id, { bytes, name });
      return [200, backend.limit === null ? {} : { id, usage: usage() }];
    },
    GET: (id) =>
      objects.has(id) ? [200, objects.get(id).bytes] : [404, { error: "None" }],
    DELETE: (id) => [200, { deleted: objects.delete(id) }],
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const body = await buffer(req);
    let answer = [404, { error: "Not found" }];
    if (url.pathname === "/storage/usage" && backend.limit !== null) {
      answer = [200, usage()];
    } else if (url.pathname === "/storage/files") {
      const prefix = url.searchParams.get("prefix");
      const files = [...objects]
        .filter(([customId]) => customId.startsWith(prefix))
        .map(([customId, { name }]) => ({ customId, name }));
      answer = [200, { files }];
    } else if (url.pathname.startsWith("/storage/object/")) {
      const id = url.pathname.split("/").pop();
      answer = routes[req.method](id, body, req.headers["x-file-name"]);
    }
    const [status, content] = answer;
    res.writeHead(status);
    res.end(Buffer.isBuffer(content) ? content : JSON.stringify(content));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const store = remoteStore("http://127.0.0.1:" + server.address().port);
  return { backend, store };
}

// A signed-in computer holding one video per size, newest first.
async function setup(t, limit, sizes) {
  const { backend, store } = await startBackend(t, limit);
  const folder = mkdtempSync(join(tmpdir(), "ap-storage-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const clipPath = (job) => join(folder, job.id + ".mp4");
  const state = { jobs: [], chats: [{ id: "c1", title: "Keep" }], saved: [] };
  const addVideo = (letter, size) => {
    const job = { id: jobId(letter), created: 1, state: "Ready", local: true };
    writeFileSync(clipPath(job), Buffer.alloc(size, letter));
    state.jobs.push(job);
  };
  const cloud = await createBackup(
    store,
    "super-secret",
    email,
    "Storage",
    profiles({}),
    { jobs: [] },
  );
  for (const [letter, size] of Object.entries(sizes)) {
    addVideo(letter, size);
  }
  const accounts = { ...profiles({}), cloud };
  const storage = createStorage();
  return {
    backend,
    store,
    accounts,
    state,
    storage,
    addVideo,
    push: () => pushBackup(store, accounts, state, clipPath, storage),
    loss: (accepted) => signOutLoss(storage, state.jobs, clipPath, accepted),
    restore: (jobs = []) => pullSession(store, accounts, { jobs }),
    // Letters of the videos sent since the last call, and of those stored.
    sent: () =>
      backend.clipUploads.splice(0).map((id) => id[clipKey(email, "").length]),
    stored: () =>
      Object.keys(sizes).filter((letter) =>
        backend.objects.has(clipKey(email, jobId(letter))),
      ),
    remove: (letter) => store.remove(clipKey(email, jobId(letter))),
  };
}

test("a video that cannot fit is not sent, and the rest still syncs", async (t) => {
  const app = await setup(t, 50 * KB, { a: 90 * KB, b: 10 * KB });
  await app.push();
  assert.deepEqual(app.sent(), ["b"]);
  assert.deepEqual(app.stored(), ["b"]);
  const key = Buffer.from(app.accounts.cloud.dek, "base64");
  const { data } = unpackVaultWithKey(await app.store.get(vaultKey(email)), key);
  assert.equal(data.chats[0].title, "Keep");
  assert.equal(data.jobs.length, 2);
  assert.deepEqual(app.storage.usage, await app.store.usage());
  assert.equal(app.storage.usage.limit, 50 * KB);
});

test("a video fits only with room for its encryption overhead", async (t) => {
  const app = await setup(t, 1, { a: 10 * KB });
  await app.push();
  const { used } = await app.store.usage();
  app.backend.limit = used + 10 * KB + 31;
  await app.push();
  assert.deepEqual(app.sent(), []);
  app.backend.limit = used + 10 * KB + 32;
  await app.push();
  assert.deepEqual(app.stored(), ["a"]);
});

test("a refused video is sent again only after space is freed", async (t) => {
  const app = await setup(t, 100 * KB, { a: 40 * KB, b: 5 * KB });
  // Another computer fills the cloud just before the first upload arrives.
  app.backend.beforeClip = () => {
    app.backend.taken = 80 * KB;
  };
  await app.push();
  assert.deepEqual(app.sent(), ["a", "b"]);
  assert.deepEqual(app.stored(), ["b"]);
  assert.equal(app.loss(), 1);
  app.backend.beforeClip = undefined;
  await app.push();
  await app.push();
  assert.deepEqual(app.sent(), []);
  app.backend.taken = 0;
  await app.push();
  assert.deepEqual(app.sent(), ["a"]);
  assert.deepEqual(app.stored(), ["a", "b"]);
  assert.equal(app.loss(), 0);
});

test("a refusal is remembered even when the numbers leave room", async (t) => {
  const app = await setup(t, 100 * KB, { a: 40 * KB });
  app.backend.reserved = 80 * KB;
  await app.push();
  await app.push();
  assert.deepEqual(app.sent(), ["a"]);
  app.backend.limit = 200 * KB;
  await app.push();
  assert.deepEqual(app.stored(), ["a"]);
});

test("deleting a video lets a waiting one sync", async (t) => {
  const app = await setup(t, 100 * KB, { a: 60 * KB, b: 60 * KB });
  await app.push();
  assert.deepEqual(app.stored(), ["a"]);
  app.state.jobs.shift();
  await app.remove("a");
  await app.push();
  assert.deepEqual(app.stored(), ["b"]);
});

test("the limit can change between two syncs", async (t) => {
  const app = await setup(t, 50 * KB, { a: 90 * KB, b: 10 * KB });
  await app.push();
  assert.deepEqual(app.stored(), ["b"]);
  app.backend.limit = 5 * KB;
  app.addVideo("c", 1 * KB);
  app.state.chats[0].title = "Renamed";
  app.sent();
  await app.push();
  assert.deepEqual(app.sent(), []);
  assert.equal(app.storage.usage.limit, 5 * KB);
  assert.deepEqual((await app.restore()).chats[0].title, "Renamed");
  assert.equal(app.loss(), 2);
  app.backend.limit = 200 * KB;
  await app.push();
  assert.deepEqual(app.sent(), ["a", "c"]);
  assert.equal(app.storage.usage.limit, 200 * KB);
  assert.equal(app.loss(), 0);
});

test("an unencrypted copy is replaced even when the cloud is nearly full", async (t) => {
  const app = await setup(t, 50 * KB, { a: 40 * KB });
  const id = clipKey(email, jobId("a"));
  await app.store.put(id, Buffer.alloc(40 * KB, "a"), jobId("a") + ".mp4");
  await app.push();
  assert.ok(isEncryptedClip(await app.store.get(id)));
  assert.equal(app.loss(), 0);
});

test("a backend without storage limits works as before", async (t) => {
  const app = await setup(t, null, { a: 90 * KB, b: 10 * KB });
  assert.equal(await app.store.usage(), null);
  await app.push();
  assert.deepEqual(app.stored(), ["a", "b"]);
  assert.equal(app.storage.usage, null);
  assert.equal(app.loss(), 0);
  await app.push();
  assert.deepEqual(app.sent(), ["a", "b"]);
});

test("only a full cloud lets a backup continue after an error", async (t) => {
  const app = await setup(t, 100 * KB, { a: 10 * KB, b: 10 * KB });
  app.backend.broken = true;
  await assert.rejects(app.push(), { status: 500 });
  assert.deepEqual(app.sent(), ["a"]);
  assert.equal(app.loss(), 2);
  app.backend.broken = false;
  await app.push();
  assert.equal(app.loss(), 0);
});

test("signing out needs consent for every video without a cloud copy", async (t) => {
  const app = await setup(t, 50 * KB, { a: 90 * KB, b: 10 * KB });
  // Nothing is confirmed before the first sync.
  assert.equal(app.loss(), 2);
  await app.push();
  assert.equal(app.loss(), 1);
  assert.equal(app.loss(1), 0);
  for (const invalid of [true, "1", NaN, -1, {}]) {
    assert.equal(app.loss(invalid), 1, String(invalid));
  }
  app.addVideo("c", 1 * KB);
  assert.equal(app.loss(1), 2);
  // Jobs without a file here have nothing to lose.
  const elsewhere = { id: jobId("d"), created: 1, state: "Ready", local: true };
  const queued = { id: jobId("e"), created: 1, state: "Queued" };
  app.state.jobs.push(elsewhere, queued);
  assert.equal(app.loss(1), 2);
});

test("a restore confirms only videos that are recorded and still stored", async (t) => {
  const app = await setup(t, 100 * KB, { a: 10 * KB, b: 10 * KB });
  await app.push();
  await app.remove("a");
  // Listed, but it could be a copy that nobody can decrypt.
  await app.store.put(clipKey(email, jobId("c")), Buffer.alloc(9), "c.mp4");
  const { backedUp } = await app.restore(app.state.jobs);
  assert.deepEqual([...backedUp], [jobId("b")]);
});

test("sizes are readable at any scale", () => {
  const cases = [
    [0, "0 MB"],
    [300, "1 KB"],
    [12 * KB, "12 KB"],
    [4 * MB, "4 MB"],
    [38.2 * MB, "38.2 MB"],
    [249.7 * MB, "249.7 MB"],
    [500 * MB, "500 MB"],
    [1024 * MB, "1 GB"],
    [1536 * MB, "1.5 GB"],
    [15.96 * 1024 * MB, "16 GB"],
    [460.4 * 1024 * MB, "460 GB"],
  ];
  for (const [bytes, text] of cases) {
    assert.equal(fmtBytes(bytes), text);
  }
});

test("the storage bar follows any limit", () => {
  const level = (used, limit) => {
    const { percent, tone, left } = storageLevel({ used, limit });
    return [percent, tone, left];
  };
  assert.deepEqual(level(0, 500), [0, "normal", 500]);
  assert.deepEqual(level(699, 1000), [69.9, "normal", 301]);
  assert.deepEqual(level(700, 1000), [70, "warn", 300]);
  assert.deepEqual(level(900, 1000), [90, "danger", 100]);
  // The limit was lowered below what is already used.
  assert.deepEqual(level(900, 300), [100, "danger", 0]);
  assert.deepEqual(level(0, 0), [100, "danger", 0]);
});

test("the account status mentions videos that are not backed up", () => {
  assert.match(backupNote(0, false), /^Cloud sync on/);
  assert.equal(
    backupNote(1, true),
    "Cloud full. 1 video is only on this computer.",
  );
  assert.equal(
    backupNote(3, true),
    "Cloud full. 3 videos are only on this computer.",
  );
  assert.doesNotMatch(backupNote(2, false), /Cloud sync on|Cloud full/);
});
