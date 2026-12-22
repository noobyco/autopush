import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createEdit, createJobs } from "../desktop/jobs.mjs";
import {
  fitSettings,
  listPrice,
  modelInfo,
  models,
  supports,
  withoutGuesses,
} from "../desktop/models.mjs";
import { generate, inspectKey } from "../desktop/providers.mjs";
import { spending } from "../src/spending.ts";

const settings = (model, duration, aspect_ratio, resolution) => ({
  prompt: "A red fox",
  title: "Fox",
  model,
  duration,
  aspect_ratio,
  resolution,
});

// Runs one job against made-up answers and returns the body that was sent.
async function run(t, job, { created, polled }) {
  const dir = mkdtempSync(tmpdir() + "/autopush-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = dir + "/video.mp4";
  writeFileSync(dir + "/source.mp4", "abc");
  const sent = [];
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    if (options.method === "POST") {
      sent.push({ url: String(url), ...JSON.parse(options.body) });
      return Response.json(created);
    }
    return String(url).startsWith("https://example.org")
      ? new Response("video")
      : Response.json(polled);
  });
  try {
    job.provider ??= modelInfo(job.model).provider;
    await generate(job, "test", () => {}, path, dir + "/source.mp4");
  } finally {
    mock.mock.restore();
  }
  return sent[0];
}
const answers = {
  grok: {
    created: { request_id: "id" },
    polled: { status: "done", video: { url: "https://example.org/v" } },
  },
  synthesia: {
    created: { id: "id" },
    polled: { status: "complete", download: "https://example.org/v" },
  },
  ltx: {
    created: { id: "id" },
    polled: {
      status: "completed",
      result: { video_url: "https://example.org/v" },
    },
  },
};

test("Grok requests carry the chosen length, ratio and resolution", async (t) => {
  for (const [model, duration, aspect_ratio, resolution] of [
    ["grok-imagine-video-1.5", 1, "21:9", "1080p"],
    ["grok-imagine-video-1.5-lite", 15, "3:4", "480p"],
    ["grok-imagine-video", 8, "9:16", "720p"],
  ]) {
    const [job] = createJobs(
      settings(model, duration, aspect_ratio, resolution),
    );
    assert.deepEqual(await run(t, job, answers.grok), {
      url: "https://api.grok.com/v1/videos/generations",
      prompt: "A red fox",
      model,
      duration,
      aspect_ratio,
      resolution,
    });
  }
});

test("LTX requests carry the model and the size in pixels", async (t) => {
  for (const [model, duration, ratio, resolution, size] of [
    ["ltx-2-5-fast", 20, "9:16", "1080p", "1080x1920"],
    ["ltx-2-5-fast", 6, "16:9", "4K", "3840x2160"],
    ["ltx-2-5-pro", 10, "1:1", "720p", "720x720"],
    ["ltx-2-5-pro", 8, "3:2", "1440p", "2160x1440"],
    ["ltx-2-5-pro", 8, "2:3", "720p", "720x1080"],
  ]) {
    const [job] = createJobs(settings(model, duration, ratio, resolution));
    assert.deepEqual(await run(t, job, answers.ltx), {
      url: "https://api.ltx.io/v2/text-to-video",
      prompt: "A red fox",
      model,
      duration,
      resolution: size,
    });
  }
});

test("Synthesia requests carry the ratio and no length or resolution", async (t) => {
  for (const ratio of ["9:16", "16:9", "1:1", "4:5", "5:4"]) {
    const [job] = createJobs(settings("synthesia-video", 8, ratio, "720p"));
    assert.ok(!("duration" in job) && !("resolution" in job));
    const { aspectRatio, ...body } = await run(t, job, answers.synthesia);
    assert.equal(aspectRatio, ratio);
    assert.deepEqual(Object.keys(body), ["url", "title", "input"]);
  }
});

test("a new job with a value the model does not support is refused", () => {
  for (const values of [
    ["unknown-model", 8, "9:16", "720p"],
    ["grok-imagine-video", 8, "9:16", "1080p"],
    ["grok-imagine-video-1.5", 16, "9:16", "720p"],
    ["grok-imagine-video-1.5", 2.5, "9:16", "720p"],
    ["grok-imagine-video-1.5", 8, "4:5", "720p"],
    ["ltx-2-5-fast", 7, "9:16", "720p"],
    ["ltx-2-5-fast", 12, "9:16", "4K"],
    ["ltx-2-5-pro", 12, "9:16", "720p"],
    ["ltx-2-5-pro", 8, "4:3", "720p"],
    ["synthesia-video", 8, "3:2", "720p"],
  ]) {
    assert.throws(() => createJobs(settings(...values)), /Invalid/);
  }
});

test("a model switch moves values to the nearest supported ones", () => {
  const moved = (...values) => {
    const { duration, aspect_ratio, resolution } = fitSettings(
      settings(...values),
    );
    return [duration, aspect_ratio, resolution];
  };
  assert.deepEqual(moved("ltx-2-5-fast", 1, "21:9", "480p"), [
    6,
    "16:9",
    "720p",
  ]);
  assert.deepEqual(moved("ltx-2-5-fast", 20, "9:16", "4K"), [10, "9:16", "4K"]);
  assert.deepEqual(moved("grok-imagine-video", 20, "4:5", "4K"), [
    15,
    "3:4",
    "720p",
  ]);
  assert.deepEqual(moved("synthesia-video", 8, "3:4", "480p"), [
    8,
    "4:5",
    "480p",
  ]);
});

test("every combination ends up supported, whatever a draft contains", () => {
  for (const model of [...Object.keys(models), "ltx-video"]) {
    for (const duration of [undefined, 0, "8", 7, 99]) {
      for (const ratio of [undefined, "", "4:5", "21:9"]) {
        for (const resolution of [undefined, "4k", "480p", "4K"]) {
          assert.ok(
            supports(fitSettings(settings(model, duration, ratio, resolution))),
            [model, duration, ratio, resolution].join(),
          );
        }
      }
    }
  }
});

test("a job queued by an older version is corrected before it is sent", async (t) => {
  const old = (model) => settings(model, 5, "1:1", "480p");
  const ltx = await run(t, old("ltx-video"), answers.ltx);
  assert.deepEqual(
    [ltx.model, ltx.duration, ltx.resolution],
    ["ltx-2-5-fast", 6, "720x720"],
  );
  const synthesia = old("synthesia-video");
  await run(t, synthesia, answers.synthesia);
  assert.equal(synthesia.duration, undefined);
  assert.equal(synthesia.resolution, undefined);
});

test("the real Grok cost is stored for new videos, edits and failures", async (t) => {
  const withCost = (ticks, status = "done") => ({
    ...answers.grok,
    polled: {
      ...answers.grok.polled,
      status,
      usage: { cost_in_usd_ticks: ticks },
    },
  });
  const [job] = createJobs(settings("grok-imagine-video", 8, "9:16", "720p"));
  await run(t, job, withCost(5_600_000_000));
  assert.deepEqual([job.cost, job.costSource], [0.56, "grok"]);

  const edit = createEdit(
    { model: "grok-imagine-video", prompt: "Sunset" },
    { ...settings("ltx-2-5-pro", 8, "9:16", "4K"), id: "a", local: true },
  );
  assert.equal(edit.resolution, "720p");
  const body = await run(t, edit, withCost(6_400_000_000));
  assert.deepEqual(Object.keys(body), ["url", "prompt", "model", "video"]);
  assert.equal(edit.cost, 0.64);

  const [failed] = createJobs(settings("grok-imagine-video", 8, "9:16", "720p"));
  await assert.rejects(run(t, failed, withCost(100_000_000, "failed")));
  assert.equal(failed.cost, 0.01);

  for (const ticks of [undefined, null, "5600000000", -1]) {
    const [unknown] = createJobs(
      settings("grok-imagine-video", 8, "9:16", "720p"),
    );
    await run(t, unknown, withCost(ticks));
    assert.ok(!("cost" in unknown));
  }
});

test("LTX says why a video failed", async (t) => {
  const [job] = createJobs(settings("ltx-2-5-fast", 8, "9:16", "720p"));
  await assert.rejects(
    run(t, job, {
      ...answers.ltx,
      polled: { status: "failed", error: { message: "Not enough credits" } },
    }),
    /Not enough credits/,
  );
});

test("list prices exist only where the provider publishes them", () => {
  const price = (...values) => listPrice(settings(...values))?.toFixed(2);
  assert.equal(price("grok-imagine-video-1.5", 8, "9:16", "720p"), "1.12");
  assert.equal(price("ltx-2-5-fast", 10, "9:16", "4K"), "3.00");
  assert.equal(price("synthesia-video", 8, "9:16", "720p"), undefined);
  assert.equal(price("unknown-model", 8, "9:16", "720p"), undefined);
});

test("spending keeps charged costs apart from list prices", () => {
  const video = (extra) => ({
    ...settings("grok-imagine-video-1.5", 10, "9:16", "720p"),
    local: true,
    ...extra,
  });
  const { charged, estimated, estimatedVideos } = spending([
    video({ cost: 1.25 }),
    video({ cost: 0.25, local: false, state: "Failed" }),
    video(),
    video({ local: false, state: "Queued" }),
    video({ model: "synthesia-video" }),
  ]);
  assert.equal(charged, 1.5);
  assert.equal(estimated.toFixed(2), "1.40");
  assert.equal(estimatedVideos, 1);
  assert.equal(spending([video()]).charged, undefined);
});

test("old jobs keep only what is known about them", () => {
  const old = (model, extra) => ({
    ...settings(model, 8, "1:1", "720p"),
    request: "id",
    ...extra,
  });
  assert.equal(withoutGuesses(old("ltx-video")).aspect_ratio, "16:9");
  const synthesia = withoutGuesses(old("synthesia-video"));
  assert.equal(synthesia.aspect_ratio, "16:9");
  assert.ok(!("duration" in synthesia) && !("resolution" in synthesia));
  for (const job of [
    old("grok-imagine-video-1.5"),
    old("removed-model"),
    { ...old("synthesia-video"), duration: 12.5, resolution: undefined },
  ]) {
    assert.deepEqual(withoutGuesses(job), job);
  }
});

test("key checks report only what the provider returned", async (t) => {
  const reply = (answer) =>
    t.mock.method(globalThis, "fetch", async (url) => answer(String(url)));

  reply(() => Response.json({}));
  for (const provider of ["grok", "synthesia"]) {
    const { details } = await inspectKey(provider, "test");
    assert.deepEqual(Object.values(details).filter(Boolean), []);
  }

  reply((url) =>
    url.endsWith("/billing/credits")
      ? Response.json({
          period: { endsAt: "2030-05-31T12:00:00Z" },
          credits: { available: "749.5", total: "1000", unit: "credits" },
        })
      : Response.json({ videos: [] }),
  );
  const { details } = await inspectKey("synthesia", "test");
  assert.match(details.credits, /^749.5 of 1.?000 credits left$/);
  assert.ok(details.period);

  reply((url) =>
    url.endsWith("/billing/credits")
      ? new Response(null, { status: 403 })
      : Response.json({ videos: [] }),
  );
  assert.equal(
    (await inspectKey("synthesia", "test")).details.credits,
    undefined,
  );
});

test("the LTX key check creates nothing and tells bad keys from good ones", async (t) => {
  let status = 404;
  t.mock.method(globalThis, "fetch", async (url, { method }) => {
    assert.equal(method, undefined);
    return Response.json({}, { status });
  });
  assert.deepEqual(await inspectKey("ltx", "test"), { details: {} });
  status = 401;
  await assert.rejects(inspectKey("ltx", "test"), { rejected: true });
  status = 500;
  await assert.rejects(
    inspectKey("ltx", "test"),
    (error) => !error.rejected && /later/.test(error.message),
  );
});
