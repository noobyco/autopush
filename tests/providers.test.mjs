import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { createJobs } from "../desktop/jobs.mjs";
import { generate, metadata, upload } from "../desktop/providers.mjs";
import { downloadVideo } from "../desktop/video-download.mjs";

const account = { id: "channel", name: "Studio", refresh: "test", client: {} };
const settings = {
  model: "grok-imagine-video-1.5",
  prompt: "one\n\ntwo",
  several: true,
  duration: 8,
  resolution: "720p",
  aspect_ratio: "9:16",
  title: "Episode {n}",
  description: "#Shorts",
  kids: false,
  channel: account.id,
  visibility: "scheduled",
  when: "2099-01-01T00:00:00Z",
  interval: 60,
  auto: true,
};
test("scheduled batch is private until staggered publication with disclosure", () => {
  const jobs = createJobs(settings, account);
  assert.equal(jobs[1].title, "Episode 2");
  assert.deepEqual(metadata(jobs[1]).status, {
    privacyStatus: "private",
    publishAt: "2099-01-01T01:00:00.000Z",
    containsSyntheticMedia: true,
    selfDeclaredMadeForKids: false,
  });
  assert.equal(createJobs({ ...settings, auto: false })[0].channel, undefined);
});
test("reject missing audience, wrong account, old schedule, invalid settings and oversized batch", () => {
  for (const change of [
    { kids: null },
    { channel: "other" },
    { when: "2001-01-01" },
    { duration: 16 },
    { prompt: "one\n\n".repeat(21) },
  ])
    assert.throws(() => createJobs({ ...settings, ...change }, account));
});
test("a script with blank lines stays one video unless several are asked for", () => {
  const script = "One shot.\n\nA rider stops.\n \n\"Hello?\"";
  const form = { ...settings, prompt: `\n${script}\n\n`, title: "" };
  for (const several of [false, undefined]) {
    const jobs = createJobs({ ...form, several }, account);
    assert.deepEqual(jobs.map((job) => job.prompt), [script]);
    assert.equal(jobs[0].title, 'One shot. A rider stops. "Hello?"');
  }
  const jobs = createJobs({ ...form, several: true }, account);
  assert.deepEqual(
    jobs.map((job) => job.prompt),
    ["One shot.", "A rider stops.", '"Hello?"'],
  );
  assert.throws(() => createJobs({ ...form, prompt: " \n\n " }, account));
});
function fixture(t) {
  const dir = mkdtempSync(tmpdir() + "/autopush-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = dir + "/video.mp4";
  writeFileSync(path, "abcdef");
  return path;
}
test("first frame is sent only on submission, then resume polls without rebilling", async (t) => {
  const path = fixture(t),
    job = { ...createJobs(settings, account)[0], image: "image/png" };
  writeFileSync(path + ".image", "png");
  let submissions = 0;
  t.mock.method(globalThis, "fetch", async (url, o) => {
    if (o.method === "POST") {
      submissions++;
      const body = JSON.parse(o.body);
      assert.equal(body.image.url, "data:image/png;base64,cG5n");
      assert.equal(body.aspect_ratio, undefined);
      return Response.json({ request_id: "id" });
    }
    if (String(url).endsWith("/id"))
      return Response.json({
        status: "done",
        video: { url: "https://example.org/out" },
      });
    return new Response("result");
  });
  await generate(job, "test", () => {}, path);
  await generate(job, "test", () => {}, path);
  assert.equal(submissions, 1);
  assert.equal(readFileSync(path, "utf8"), "result");
});
test("resumable upload probes session and sends remaining bytes only", async (t) => {
  const path = fixture(t),
    job = createJobs(settings, account)[0];
  const session = "https://www.googleapis.com/session";
  let created = 0;
  t.mock.method(globalThis, "fetch", async (url, o) => {
    if (url.includes("oauth2")) return Response.json({ access_token: "test" });
    if (url !== session) {
      created++;
      assert.equal(JSON.parse(o.body).status.privacyStatus, "private");
      return new Response(null, { headers: { location: session } });
    }
    if (!o.body)
      return new Response(null, {
        status: 308,
        headers: { range: "bytes=0-2" },
      });
    const data = await new Response(o.body).text();
    if (data === "abcdef") throw Error("disconnected");
    assert.equal(data, "def");
    assert.equal(o.headers["Content-Range"], "bytes 3-5/6");
    return Response.json({ id: "youtubeId" });
  });
  await assert.rejects(
    upload(job, account, path, () => {}),
    /disconnected/,
  );
  assert.equal(await upload(job, account, path, () => {}), "youtubeId");
  assert.equal(created, 1);
});

test("a provider key is never used with a model of another provider", async (t) => {
  const path = fixture(t);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, { headers, redirect }) => {
    // The key must not follow a redirect either.
    assert.equal(redirect, "error");
    requests.push([new URL(url).hostname, headers.Authorization]);
    return Response.json({ error: "stop" }, { status: 400 });
  });
  const run = (provider, model) => {
    const job = { ...createJobs(settings, account)[0], provider, model };
    return assert.rejects(generate(job, provider + "-key", () => {}, path));
  };
  const grok = "grok-imagine-video-1.5";
  for (const [provider, model] of [
    ["grok", "synthesia-video"],
    ["grok", "ltx-video"],
    [undefined, "ltx-video"],
    ["synthesia", "ltx-video"],
    ["ltx", grok],
    ["grok", "unknown"],
    ["grok", undefined],
  ]) {
    await run(provider, model);
  }
  assert.deepEqual(requests, []);
  await run("grok", grok);
  await run("synthesia", "synthesia-video");
  await run("ltx", "ltx-video");
  assert.deepEqual(requests, [
    ["api.grok.com", "Bearer grok-key"],
    ["api.synthesia.io", "synthesia-key"],
    ["api.ltx.io", "Bearer ltx-key"],
  ]);
});

test("videos are only downloaded over https from public hosts", async (t) => {
  const path = fixture(t);
  const redirect = (location) =>
    new Response(null, { status: 302, headers: { location } });
  let answer;
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push(String(url));
    assert.equal(options.headers, undefined);
    return answer(String(url));
  });
  const unsafe = [
    "http://cdn.example/clip",
    "file:///etc/hosts",
    "https://localhost/clip",
    "https://localhost./clip",
    "https://127.0.0.1/clip",
    "https://2130706433/clip",
    "https://10.1.2.3/clip",
    "https://172.20.0.1/clip",
    "https://192.168.1.1/clip",
    "https://169.254.169.254/latest",
    "https://0.0.0.0/clip",
    "https://[::1]/clip",
    "https://[::ffff:127.0.0.1]/clip",
    "https://[fe80::1]/clip",
    "https://[fd00::1]/clip",
  ];
  for (const url of unsafe) {
    await assert.rejects(downloadVideo(url, path), /unsafe/, url);
  }
  assert.deepEqual(requests, []);
  for (const url of unsafe) {
    answer = () => redirect(url);
    await assert.rejects(downloadVideo("https://cdn.example/a", path), /unsafe/);
  }
  assert.ok(requests.every((url) => url === "https://cdn.example/a"));

  answer = (url) =>
    url.endsWith("/a") ? redirect("/b") : new Response("video");
  await downloadVideo("https://cdn.example/a", path);
  assert.equal(readFileSync(path, "utf8"), "video");
  answer = () => redirect("/a");
  await assert.rejects(downloadVideo("https://cdn.example/a", path), /redirect/);
  answer = () => new Response("gone", { status: 410 });
  await assert.rejects(downloadVideo("https://cdn.example/a", path), /410/);
});

test("a video above the size limit is refused and leaves no file", async (t) => {
  const path = fixture(t);
  rmSync(path);
  t.mock.method(globalThis, "fetch", async () => new Response("0123456789"));
  await assert.rejects(downloadVideo("https://cdn.example/a", path, 9), /large/);
  assert.ok(!existsSync(path) && !existsSync(path + ".part"));
  await downloadVideo("https://cdn.example/a", path, 10);
  assert.equal(readFileSync(path, "utf8"), "0123456789");
});
