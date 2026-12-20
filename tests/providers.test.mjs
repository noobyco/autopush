import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createJobs } from "../desktop/jobs.mjs";
import { generate, metadata, upload } from "../desktop/providers.mjs";

const account = { id: "channel", name: "Studio", refresh: "test", client: {} };
const settings = {
  model: "grok-imagine-video-1.5",
  prompt: "one\n\ntwo",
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
