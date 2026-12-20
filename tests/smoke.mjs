import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { _electron } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const dir = mkdtempSync(tmpdir() + "/autopush-");
delete process.env.ELECTRON_RUN_AS_NODE;
const launch = () =>
  _electron.launch({
    executablePath: process.env.PACKAGED ? process.env.PACKAGED : undefined,
    args: [...(process.env.PACKAGED ? [] : ["."]), "--user-data-dir=" + dir],
    env: {
      ...process.env,
      XAI_API_KEY: "test",
      AUTOPUSH_CLOUD_DIR: dir + "/cloud",
      AUTOPUSH_GOOGLE_CLIENT_ID: process.env.TEST_BUNDLED
        ? ""
        : "mock.apps.googleusercontent.com",
      AUTOPUSH_GOOGLE_CLIENT_SECRET: process.env.TEST_BUNDLED ? "" : "mock",
    },
  });
let app = await launch();
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => console.error(e));
  page.on("console", (m) => console.log(m.text().slice(0, 180)));
  await page.waitForSelector("main");
  console.log(
    await app.evaluate(({ app }) => [
      app.getPath("userData"),
      app.getAppMetrics().map((m) => [m.type, m.memory.workingSetSize]),
    ]),
  );
  const pids = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => m.pid),
  );
  if (process.platform === "linux")
    console.log(
      "Total PSS MiB",
      pids.reduce(
        (sum, pid) =>
          sum +
          Number(
            readFileSync("/proc/" + pid + "/smaps_rollup", "utf8").match(
              /^Pss:\s+(\d+)/m,
            )[1],
          ),
        0,
      ) / 1024,
    );
  const mp4 = execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=c=red:s=80x144:d=1",
    "-c:v",
    "libx264",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  await app.evaluate(({ shell, dialog }, video) => {
    const original = globalThis.fetch;
    let signedIn = 0;
    dialog.showOpenDialog = async () => {
      throw Error("Unexpected file picker");
    };
    shell.openExternal = async (url) => {
      if (!url.startsWith("https://accounts.google.com/"))
        throw Error("Wrong sign-in URL");
      const q = new URL(url).searchParams;
      if (q.get("client_id") !== "mock.apps.googleusercontent.com")
        throw Error("Wrong application client");
      const redirect = new URL(q.get("redirect_uri"));
      if (redirect.hostname !== "127.0.0.1" || !q.get("code_challenge"))
        throw Error("Bad redirect");
      redirect.searchParams.set("state", q.get("state"));
      redirect.searchParams.set("code", "mock");
      await original(redirect);
    };
    globalThis.fetch = async (url, options) => {
      url = String(url);
      if (url.endsWith("/api-key")) return Response.json({ name: "My key" });
      if (
        url.endsWith("generations") &&
        options.headers.Authorization !== "Bearer xai-test-second"
      )
        throw Error("Wrong Grok profile");
      if (url.endsWith("generations"))
        return Response.json({ request_id: "mock" });
      if (url.endsWith("/mock"))
        return Response.json({
          status: "done",
          video: { url: "https://example.org/movie" },
        });
      if (url.endsWith("/movie"))
        return new Response(Buffer.from(video, "base64"));
      if (url.includes("oauth2.googleapis.com")) {
        const id = options.body.get("refresh_token") || String(++signedIn);
        return Response.json({ refresh_token: id, access_token: id });
      }
      if (url.includes("/channels?"))
        return Response.json({
          items: [
            {
              id: "channel" + signedIn,
              snippet: { title: "Test channel " + signedIn },
            },
          ],
        });
      if (url.includes("/upload/youtube/")) {
        if (options.headers.Authorization !== "Bearer 2")
          throw Error("Wrong YouTube token");
        if (JSON.parse(options.body).status.privacyStatus !== "private")
          throw Error("Unexpected visibility");
        return new Response(null, {
          headers: { location: "https://www.googleapis.com/session" },
        });
      }
      if (url.endsWith("/session")) {
        if (
          Buffer.from(await new Response(options.body).arrayBuffer()).toString(
            "base64",
          ) !== video
        )
          throw Error("Wrong bytes");
        return Response.json({ id: "mockVideo" });
      }
      throw Error("Unexpected API request");
    };
  }, mp4.toString("base64"));
  for (const width of [1280, 375, 768, 820, 1920, 320]) {
    await page.setViewportSize({ width, height: 850 });
    if (process.env.CAPTURE)
      await page.screenshot({
        path: "/tmp/studio" + width + ".png",
        fullPage: true,
      });
    const pixels = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    console.log(width, pixels);
    assert.ok(pixels <= width);
  }
  await page.locator("#prompt").fill("Saved idea");
  await page.getByLabel("Save prompt", { exact: true }).click();
  await page.getByText("Saved prompts").click();
  await page.locator(".saved").click();
  await page.getByText("Queue", { exact: true }).click();
  await page.getByText("Pause queue").click();
  await page.getByText("Resume queue").waitFor();
  await page.getByText("Studio", { exact: true }).click();
  await page.locator("#frame").setInputFiles({
    name: "image.png",
    mimeType: "image/png",
    buffer: execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=90x160",
      "-frames:v",
      "1",
      "-f",
      "image2pipe",
      "-vcodec",
      "png",
      "pipe:1",
    ]),
  });
  await page.locator("#ratio").waitFor();
  assert.equal(await page.locator("#ratio").inputValue(), "9:16");
  const manage = page.getByRole("button", { name: "Accounts", exact: true });
  const dialog = page.getByRole("dialog");
  await manage.click();
  await dialog.getByText("Add Grok").click();
  await page.locator("#nickname").fill("Work");
  await page.locator("#key").fill("xai-test-second");
  await dialog.getByLabel("Auto sign-out for new accounts").selectOption("7");
  await dialog.getByText("Connect Grok").click();
  await dialog.getByText(/Work ·/).waitFor();
  await dialog
    .getByLabel("Auto sign-out for new accounts")
    .selectOption("month");
  await dialog.getByText("Add YouTube").click();
  assert.equal(await dialog.locator("input").count(), 0);
  await dialog.getByText(/Test channel 1/).waitFor();
  await dialog
    .getByLabel("Auto sign-out for new accounts")
    .selectOption("never");
  await dialog.getByText("Add YouTube").click();
  await dialog.getByText(/Test channel 2/).waitFor();
  if (process.env.CAPTURE) {
    await page.setViewportSize({ width: 880, height: 820 });
    await dialog.screenshot({ path: "/tmp/accounts-panel.png" });
  }
  for (const width of [375, 768, 1280, 1920, 320]) {
    await page.setViewportSize({ width, height: 720 });
    assert.ok(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await page.keyboard.press("Escape");
  await page.getByText("Publish", { exact: true }).click();
  await page.locator("#auto").click();
  await page.getByLabel("Made for kids?").selectOption("no");
  await dialog.getByText("Done").click();
  await page.locator("#prompt").fill("test one\n\ntest two");
  await page.locator(".generate").click();
  await page.getByText("Confirm & queue").click();
  await page.locator("nav button").nth(1).click();
  await page.locator("article").first().waitFor();
  assert.equal(await page.locator("article").count(), 2);
  await page.getByText("Cancel", { exact: true }).first().click();
  await page.getByText("Cancelled", { exact: true }).waitFor();
  await manage.click();
  await dialog.getByLabel("Disconnect Work").click();
  await dialog.getByText("Confirm removal").click();
  await dialog.getByRole("alert").waitFor();
  await dialog.getByRole("button", { name: /Environment/ }).click();
  await dialog
    .getByRole("button", { name: /Test channel 1/ })
    .first()
    .click();
  await page.keyboard.press("Escape");
  const state = await page.evaluate(() => window.studio.call("load"));
  assert.equal(state.youtubeId, "channel1");
  assert.notEqual(state.grokId, state.jobs[1].grokId);
  assert.ok(!JSON.stringify(state).includes("xai-test-second"));
  await page.getByText("Resume queue").click();
  await page.getByText("Library", { exact: true }).click();
  await page.locator("video").evaluate((v) => v.play());
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 0,
  );
  await page.keyboard.press("Escape");
  await page.getByText("Uploaded", { exact: true }).waitFor();
  console.log("Playback and mock OAuth auto-upload passed");
  const before = await page.evaluate(() => window.studio.call("load"));
  assert.equal(before.secure, true);
  assert.ok(before.grok.find((p) => p.name === "Work").expiresAt > Date.now());
  assert.ok(before.youtube[0].expiresAt > Date.now());
  assert.equal(before.youtube[1].expiresAt, null);
  assert.ok(!readFileSync(dir + "/credentials").includes("xai-test-second"));
  await app.close();
  app = await launch();
  const reopened = await app.firstWindow();
  await reopened.waitForSelector("main");
  const after = await reopened.evaluate(() => window.studio.call("load"));
  for (const field of ["grok", "youtube", "grokId", "youtubeId"])
    assert.deepEqual(after[field], before[field]);
  assert.equal(after.googleReady, true);
  console.log("Encrypted accounts and selections survived restart");
  await app.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 32 * 86400000;
  });
  const expired = await reopened.evaluate(() => window.studio.call("load"));
  assert.equal(expired.grok.length, 1);
  assert.deepEqual(
    expired.youtube.map((p) => p.id),
    ["channel2"],
  );
  await app.close();
  app = await launch();
  const finalWindow = await app.firstWindow();
  await finalWindow.waitForSelector("main");
  const restored = await finalWindow.evaluate(() => window.studio.call("load"));
  assert.deepEqual(restored.youtube, expired.youtube);
  assert.deepEqual(restored.grok, expired.grok);
  console.log("Expired credentials stayed removed after restart");
} finally {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}
