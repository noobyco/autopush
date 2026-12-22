import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { grokProfile } from "../desktop/accounts.mjs";
import { jobId, password, startApp, startBackend } from "./app-harness.mjs";

const email = "owner@example.com";
const other = "other@example.com";
const grok = grokProfile("xai-key", "My key");
const youtube = {
  id: "channel",
  name: "My channel",
  refresh: "refresh",
  client: { client_id: "client" },
};
const connected = { grok: [grok], youtube: [youtube] };
const makeJob = (letter, fields = {}) => ({
  id: jobId(letter),
  created: 1,
  prompt: "Snow " + letter,
  title: "Snow",
  state: "Ready",
  model: "grok-imagine-video-1.5",
  provider: "grok",
  providerId: grok.id,
  grokId: grok.id,
  duration: 5,
  aspect_ratio: "9:16",
  resolution: "720p",
  ...fields,
});
const publishing = {
  channel: youtube.id,
  channelName: youtube.name,
  description: "",
  visibility: "unlisted",
  kids: false,
  when: "",
};

test("jobs from the vault never start, and resuming one takes a click", async (t) => {
  const backend = await startBackend(t);
  const cloud = await backend.addAccount(email, {
    library: {
      jobs: [
        makeJob("a", { state: "Queued" }),
        makeJob("b", { state: "Generating", request: "planted" }),
        makeJob("c", {
          state: "Queued",
          local: true,
          ...publishing,
          channelName: "Another channel",
          session: "https://www.googleapis.com/planted",
        }),
        makeJob("d", { state: "Uploading", local: true, ...publishing }),
      ],
    },
  });
  backend.storeClip(email, jobId("c"), "video c");
  backend.storeClip(email, jobId("d"), "video d");
  const app = await startApp(t, backend, {
    accounts: { ...connected, cloud },
    state: { jobs: [], paused: false },
  });
  await app.until(() => app.hasVideo(jobId("d")), "the downloads");
  await app.sync();
  assert.deepEqual(app.outside, []);
  for (const letter of ["a", "b", "c", "d"]) {
    const job = app.job(jobId(letter));
    assert.equal(job.state, "Failed", letter);
    assert.match(job.error, /not finished/);
    assert.equal(job.resuming, false);
    assert.equal(job.uploadStarted, false);
  }
  assert.equal(app.job(jobId("c")).channelName, "My channel");

  await app.call("retry", { id: jobId("c") });
  await app.until(() => app.job(jobId("c")).state === "Uploaded", "the upload");
  const [, upload, ...rest] = app.outside;
  assert.equal(upload.key, "Bearer access-refresh");
  assert.equal(JSON.parse(upload.body).status.privacyStatus, "unlisted");
  assert.deepEqual(
    rest.map(({ url, body }) => [url, body]),
    [["https://www.googleapis.com/session", "video c"]],
  );
});

test("this computer's own queued job still runs after a restore", async (t) => {
  const backend = await startBackend(t);
  const queued = makeJob("a", { state: "Queued" });
  const cloud = await backend.addAccount(email, {
    library: { jobs: [queued] },
  });
  const app = await startApp(t, backend, {
    accounts: { ...connected, cloud },
    state: { jobs: [queued] },
  });
  await app.until(() => app.job(queued.id)?.state === "Ready", "the video");
  const [request] = app.outside;
  assert.equal(request.url, "https://api.grok.com/v1/videos/generations");
  assert.equal(request.key, "Bearer xai-key");
});

test("a badly typed studio.json opens with its valid jobs", async (t) => {
  const backend = await startBackend(t);
  const app = await startApp(t, backend, {
    state: {
      jobs: [{ ...makeJob("a"), prompt: { a: 1 } }, null, makeJob("b")],
      chats: [{ id: "chat", title: ["x"], draft: { prompt: 7 } }, 5],
      saved: "none",
      activeChat: {},
    },
  });
  const { jobs, chats, saved, activeChat } = await app.call("load");
  assert.deepEqual(
    jobs.map((job) => [job.id, job.prompt]),
    [
      [jobId("a"), ""],
      [jobId("b"), "Snow b"],
    ],
  );
  assert.deepEqual(chats, [{ id: "chat", updated: 0, draft: { prompt: "" } }]);
  assert.deepEqual(saved, []);
  assert.equal(activeChat, "legacy");
});

// A computer whose session ended while it held one video and one chat.
async function expiredSession(t, backend, { owner = true } = {}) {
  const cloud = await backend.addAccount(email);
  await backend.addAccount(other, {
    library: { jobs: [makeJob("f")], saved: ["Theirs"] },
  });
  const app = await startApp(t, backend, {
    accounts: owner ? { ...connected, cloud } : connected,
    videos: [jobId("a")],
    state: {
      jobs: [makeJob("a", { local: true })],
      chats: [{ id: "mine", title: "Mine", updated: 1 }],
      saved: ["Mine"],
    },
  });
  if (owner) {
    await app.sync();
    backend.refuse = (route) =>
      route.includes("/storage/") && [401, { error: "Session revoked." }];
    const ended = await app.call("sync");
    assert.equal(ended.cloud, null);
    assert.equal(ended.jobs.length, 1);
    backend.refuse = () => undefined;
  }
  return app;
}
const login = (app, address, discard) =>
  app.call("login", { email: address, password, discard });

test("the owner signing in again keeps the library and the accounts", async (t) => {
  const backend = await startBackend(t);
  const app = await expiredSession(t, backend);
  const state = await login(app, " Owner@Example.com ");
  assert.equal(state.discard, undefined);
  assert.equal(state.cloud.email, email);
  assert.ok(state.jobs.some((job) => job.id === jobId("a") && job.local));
  assert.deepEqual(state.saved, ["Mine"]);
  assert.equal(state.youtube.length, 1);
  assert.equal(state.grok.length, 1);
});

test("another account removes the previous library only after consent", async (t) => {
  for (const action of ["login", "register"]) {
    const backend = await startBackend(t);
    const app = await expiredSession(t, backend);
    const address = action === "login" ? other : "new@example.com";
    const enter = (discard) =>
      app.call(action, { email: address, password, discard });

    const refused = await enter();
    assert.equal(refused.discard, 1);
    assert.equal(refused.owner, email);
    assert.equal(refused.cloud, null);
    backend.refuse = (route) =>
      route.includes("/auth/") && [401, { error: "Wrong password." }];
    await assert.rejects(enter(1), /Wrong password/);
    backend.refuse = () => undefined;
    assert.ok(app.hasVideo(jobId("a")));
    assert.equal((await app.call("load")).jobs.length, 1);

    const state = await enter(1);
    assert.equal(state.cloud.email, address);
    assert.ok(!app.hasVideo(jobId("a")));
    assert.ok(!state.jobs.some((job) => job.id === jobId("a")));
    assert.deepEqual(state.saved, action === "login" ? ["Theirs"] : []);
    assert.deepEqual([state.grok, state.youtube], [[], []]);
    assert.deepEqual(app.credentials().grok, []);
    assert.equal(state.wiped > 0, true);

    await app.sync();
    const vault = JSON.stringify(backend.vault(address));
    assert.ok(!vault.includes("Mine") && !vault.includes(jobId("a")));
    assert.ok(!backend.hasClip(address, jobId("a")));
    assert.ok(backend.hasClip(email, jobId("a")));
  }
});

test("consent covers only what was here when it was given", async (t) => {
  const backend = await startBackend(t);
  const app = await expiredSession(t, backend);
  await app.call("pause");
  const resumed = makeJob("b", { state: "Failed", request: "request" });
  const again = await startApp(t, backend, {
    folder: app.folder,
    state: { ...app.stored(), jobs: [...app.stored().jobs, resumed] },
  });
  assert.equal((await login(again, other)).discard, 1);
  backend.refuse = async (route) => {
    if (route === "POST /auth/login") {
      await again.call("retry", { id: resumed.id });
    }
  };
  await assert.rejects(login(again, other, 1), /library changed/);
  const { cloud, jobs } = await again.call("load");
  assert.equal(cloud, null);
  assert.equal(jobs.length, 2);
  assert.ok(again.hasVideo(jobId("a")));
});

test("a library that never had an owner is adopted", async (t) => {
  const backend = await startBackend(t);
  const app = await expiredSession(t, backend, { owner: false });
  const state = await login(app, other);
  assert.equal(state.discard, undefined);
  assert.equal(state.jobs.length, 2);
  assert.equal(state.grok.length, 1);
  await app.sync();
  assert.ok(backend.hasClip(other, jobId("a")));
  assert.deepEqual(backend.vault(other).saved.sort(), ["Mine", "Theirs"]);
});

test("the owner survives a restart, also for installs that never recorded it", async (t) => {
  const backend = await startBackend(t);
  // The first start already finds an ended session.
  backend.refuse = (route) =>
    route.includes("/storage/") && [401, { error: "Session revoked." }];
  const cloud = {
    email,
    name: "Owner",
    salt: "c2FsdA==",
    dek: "a2V5",
    token: "old",
  };
  const first = await startApp(t, backend, {
    accounts: { ...connected, cloud },
    videos: [jobId("a")],
    state: { jobs: [makeJob("a", { local: true })] },
  });
  await first.until((state) => state?.syncError, "the end of the session");
  assert.equal(first.credentials().cloud, undefined);
  backend.refuse = () => undefined;
  await backend.addAccount(other);
  const app = await startApp(t, backend, { folder: first.folder });
  assert.equal((await login(app, other)).discard, 1);
  assert.ok(app.hasVideo(jobId("a")));
});

test("signing out ends the server session last and never waits for it", async (t) => {
  for (const [name, answer] of [
    ["new", undefined],
    ["older", [404, { error: "Not found" }]],
    ["silent", new Promise(() => {})],
  ]) {
    const backend = await startBackend(t);
    const cloud = await backend.addAccount(email);
    const app = await startApp(t, backend, {
      accounts: { ...connected, cloud },
      videos: [jobId("a")],
      state: { jobs: [makeJob("a", { local: true })] },
    });
    backend.refuse = (route) => route === "POST /auth/logout" && answer;
    const state = await app.call("logout");
    assert.equal(state.cloud, null, name);
    assert.equal(state.syncError, "", name);
    assert.ok(backend.hasClip(email, jobId("a")), name);
    await app.until(() => backend.log.at(-1).route.includes("logout"), name);
    assert.equal(backend.log.at(-1).authorization, "Bearer " + cloud.token);
    // Google ends access on every computer, so signing out leaves it alone.
    assert.deepEqual(app.outside, []);
  }
});

test("disconnecting a YouTube channel revokes its Google access", async (t) => {
  const backend = await startBackend(t);
  const app = await startApp(t, backend, { accounts: connected });
  await app.call("disconnect", { provider: "youtube", id: youtube.id });
  await app.until(() => app.outside.length, "the revocation");
  assert.deepEqual(
    app.outside.map(({ method, url, body }) => [method, url, body]),
    [["POST", "https://oauth2.googleapis.com/revoke", "token=refresh"]],
  );
  await app.call("disconnect", { provider: "grok", id: grok.id });
  await delay(20);
  assert.equal(app.outside.length, 1);
});

test("a video deleted offline stays deleted and leaves the cloud later", async (t) => {
  const backend = await startBackend(t);
  const cloud = await backend.addAccount(email);
  const first = await startApp(t, backend, {
    accounts: { cloud },
    videos: [jobId("a"), jobId("b")],
    state: {
      jobs: [makeJob("a", { local: true }), makeJob("b", { local: true })],
    },
  });
  await first.sync();
  assert.ok(backend.hasClip(email, jobId("a")));

  backend.refuse = () => [503, { error: "Offline." }];
  await first.call("delete", { id: jobId("a") });
  const refuseDelete = (route) =>
    route.startsWith("DELETE") && [500, { error: "Storage failed." }];

  // The vault and the stored video still name it when the app starts again.
  backend.refuse = refuseDelete;
  const app = await startApp(t, backend, { folder: first.folder });
  const failed = await app.sync();
  assert.deepEqual(
    failed.jobs.map((job) => job.id),
    [jobId("b")],
  );
  assert.match(failed.syncError, /Storage failed/);
  assert.ok(backend.hasClip(email, jobId("a")));

  // Signing out and in again does not bring it back either.
  await app.call("logout");
  const back = await login(app, email);
  assert.ok(!back.jobs.some((job) => job.id === jobId("a")));
  backend.refuse = () => undefined;
  const synced = await app.sync();
  assert.equal(synced.syncError, "");
  assert.ok(!backend.hasClip(email, jobId("a")));
  assert.ok(backend.hasClip(email, jobId("b")));
  await app.call("pause");
  assert.deepEqual(app.stored().deletions, {});
});
