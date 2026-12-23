import test from "node:test";
import assert from "node:assert/strict";
import { storedLibrary, vaultLibrary } from "../desktop/library.mjs";

const id = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const job = {
  id,
  created: 5,
  prompt: "Snow",
  title: "Snow",
  state: "Failed",
  error: "Provider error",
  model: "grok-imagine-video-1.5",
  provider: "grok",
  providerId: "key-hash",
  grokId: "key-hash",
  grokName: "My key",
  duration: 8,
  aspect_ratio: "1080:1351",
  resolution: "720p",
  cost: 0.42,
  costSource: "grok",
  image: "image/png",
  chatId: "chat",
  local: true,
  channel: "channel",
  channelName: "Channel",
  description: "#Shorts",
  visibility: "scheduled",
  kids: false,
  when: "2099-01-01T00:00:00.000Z",
};
const draft = {
  plan: "Free",
  prompt: "Idea",
  model: "ltx-video",
  duration: 8,
  aspect_ratio: "9:16",
  resolution: "720p",
  auto: false,
  several: true,
  title: "",
  description: "#Shorts",
  visibility: "private",
  kids: "yes",
  when: "2099-01-01T10:30",
  interval: 60,
};
const chat = { id: "chat", title: "Chat", archived: true, updated: 9, draft };

test("a valid library is unchanged", () => {
  const library = { jobs: [job], chats: [chat], saved: ["Idea"] };
  const vault = vaultLibrary({ ...library, name: "Name", activeChat: "chat" });
  assert.deepEqual(
    { jobs: vault.jobs, chats: vault.chats, saved: vault.saved },
    library,
  );
  assert.equal(vault.name, "Name");
  assert.equal(vault.activeChat, "chat");
  const own = { ...job, state: "Uploading", request: 42, session: "https://s" };
  const state = {
    ...library,
    jobs: [own],
    activeChat: "chat",
    paused: true,
    owner: "a@b.co",
    deletions: { ["0".repeat(32)]: [id] },
  };
  assert.deepEqual(storedLibrary(state), state);
});

test("only jobs from the cloud are stopped, and lose what could resume them", () => {
  for (const state of ["Queued", "Generating", "Uploading"]) {
    const [restored] = vaultLibrary({
      jobs: [{ ...job, state, request: "r", session: "s" }],
    }).jobs;
    assert.equal(restored.state, "Failed");
    assert.match(restored.error, /not finished/);
    assert.ok(!("request" in restored) && !("session" in restored));
    const [own] = storedLibrary({ jobs: [{ ...job, state }] }).jobs;
    assert.equal(own.state, state);
  }
  // Resuming an upload that already has a video would publish it twice.
  const published = { ...job, state: "Queued", video: "youtubeId" };
  assert.equal(vaultLibrary({ jobs: [published] }).jobs[0].state, "Uploaded");
});

test("unknown fields and values of the wrong type or size are left out", () => {
  const wrong = {
    id: id.toUpperCase(),
    created: "now",
    prompt: { a: 1 },
    title: ["x"],
    state: "Flow",
    model: "constructor",
    provider: "youtube",
    duration: "8",
    aspect_ratio: "1/1); color: red",
    resolution: "720p; color: red",
    image: "text/html",
    video: "../x",
    error: 1,
    chatId: "x".repeat(65),
    when: "soon",
    accounts: ["x"],
  };
  assert.deepEqual(vaultLibrary({ jobs: [wrong] }).jobs, [
    { id, created: 0, prompt: "", title: "", state: "Failed" },
  ]);
  const [local] = storedLibrary({ jobs: [{ ...wrong, local: true }] }).jobs;
  assert.equal(local.state, "Ready");
  const long = { ...job, prompt: "x".repeat(200000) };
  assert.equal(vaultLibrary({ jobs: [long] }).jobs[0].prompt.length, 100000);
  assert.deepEqual(
    vaultLibrary({
      chats: [{ ...chat, title: 1, updated: null, draft: { prompt: 1 } }],
    }).chats,
    [{ id: "chat", archived: true, updated: 0, draft: { prompt: "" } }],
  );
});

test("a video keeps a ratio and resolution that this version does not offer", () => {
  for (const [aspect_ratio, resolution] of [
    ["21:9", "4k"],
    ["3:4", "2160p"],
    ["1:1", "3840x2160"],
  ]) {
    const video = { ...job, aspect_ratio, resolution, duration: 60 };
    assert.deepEqual(vaultLibrary({ jobs: [video] }).jobs, [video]);
    assert.deepEqual(storedLibrary({ jobs: [video] }).jobs, [video]);
  }
  const { aspect_ratio, resolution, ...rest } = job;
  const odd = { ...rest, aspect_ratio: "wide", resolution: { height: 720 } };
  assert.deepEqual(vaultLibrary({ jobs: [odd] }).jobs, [rest]);
});

test("a channel needs a visibility and an audience the user can see", () => {
  for (const change of [{ visibility: "PUBLIC" }, { kids: "no" }]) {
    const [restored] = vaultLibrary({ jobs: [{ ...job, ...change }] }).jobs;
    assert.equal(restored.channel, undefined);
    assert.equal(restored.channelName, undefined);
  }
});

test("any other content gives an empty library", () => {
  const junk = { jobs: {}, chats: "x", saved: 5, encryptedClips: "x" };
  for (const value of [null, undefined, 5, "text", [], junk]) {
    const { jobs, chats, saved, encryptedClips } = vaultLibrary(value);
    assert.deepEqual([jobs, chats, saved, encryptedClips], [[], [], [], []]);
    const state = storedLibrary(value);
    assert.deepEqual([state.jobs, state.chats, state.saved], [[], [], []]);
    assert.equal(state.activeChat, "legacy");
  }
  const mixed = [null, 5, { ...job, id: "../../x" }, job, { ...job }];
  assert.deepEqual(vaultLibrary({ jobs: mixed }).jobs, [job]);
  const { clipSecret, photo } = vaultLibrary({ clipSecret: {}, photo: "x" });
  assert.deepEqual([clipSecret, photo], [undefined, null]);
});
