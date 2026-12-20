import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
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
      if (signedIn === 2 && q.get("scope") !== "openid email")
        throw Error("Flow must not request YouTube access");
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
      if (url.endsWith("/edits")) {
        const body = JSON.parse(options.body);
        if (
          body.model !== "grok-imagine-video" ||
          body.video.url !== "data:video/mp4;base64," + video ||
          body.prompt !== "Make it blue" ||
          "duration" in body ||
          "resolution" in body ||
          "aspect_ratio" in body
        )
          throw Error("Incorrect edit request");
        await new Promise((resolve) => setTimeout(resolve, 800));
        return Response.json({ request_id: "mock" });
      }
      if (url.endsWith("generations"))
        return Response.json({ request_id: "mock" });
      if (url.endsWith("/mock"))
        return Response.json({
          status: "done",
          video: { url: "https://example.org/movie" },
        });
      if (url.endsWith("/movie"))
        return new Response(Buffer.from(video, "base64"));
      if (url.endsWith("/v1/userinfo"))
        return Response.json({
          sub: "test",
          email: "flow@example.com",
          email_verified: true,
        });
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
  await page.getByRole("dialog").waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".model-trigger").count(), 0);
  await page.getByText("Add provider", { exact: true }).click();
  for (const width of [320, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 780 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.getByText("Verify environment key").click();
  await page.getByText("Connected", { exact: true }).waitFor();
  await page.getByText("Back to Studio").click();
  await page.locator(".model-trigger").click();
  assert.equal(
    await page.locator(".provider-list [aria-label='Google Flow']").count(),
    0,
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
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
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator("#prompt").fill("Saved idea");
  await page.getByLabel("Save prompt", { exact: true }).click();
  await page.getByText("Saved prompts").click();
  await page.locator(".saved").click();
  await page.evaluate(() => window.studio.call("pause"));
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
  await page.locator(".frame-thumb").waitFor();
  assert.match(await page.locator(".estimate").innerText(), /9:16/);
  const manage = page
    .getByRole("button", { name: "My settings" })
    .or(page.getByRole("button", { name: "Settings", exact: true }));
  const dialog = page.getByRole("dialog");
  const detail = page.locator(".manager-detail");
  const side = page.getByRole("navigation", { name: "Settings sections" });
  await manage.click();
  await side.getByText("Providers").click();
  await detail.getByText("Add Grok").click();
  await page.locator("#nickname").fill("Work");
  await page.locator("#key").fill("xai-test-second");
  await detail.getByLabel("Auto sign-out for new accounts").selectOption("7");
  await detail.getByText("Connect Grok").click();
  await detail.getByText(/Work ·/).waitFor();
  await side.getByText("Accounts").click();
  assert.equal(await page.locator(".manager-box").getByText("Grok").count(), 0);
  await page.locator(".manager-list").getByText("YouTube").click();
  await detail
    .getByLabel("Auto sign-out for new accounts")
    .selectOption("month");
  await detail.getByText("Add YouTube").click();

  await detail.getByText(/Test channel 1/).waitFor();
  await detail
    .getByLabel("Auto sign-out for new accounts")
    .selectOption("never");
  await detail.getByText("Add YouTube").click();
  await detail.getByText(/Test channel 2/).waitFor();
  if (process.env.CAPTURE) {
    await page.setViewportSize({ width: 880, height: 820 });
    await detail.screenshot({ path: "/tmp/accounts-panel.png" });
  }
  for (const width of [375, 768, 1280, 1920, 320]) {
    await page.setViewportSize({ width, height: 720 });
    assert.ok(
      await page
        .locator(".manager-box")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
  await page.locator("#prompt").fill("test one\n\ntest two");
  await page.locator(".generate").click();
  await page.locator("#auto").click();
  await page.getByLabel("Made for kids?").selectOption("no");
  await page.getByRole("button", { name: "Confirm generation" }).click();
  await page.locator(".render-preview").first().waitFor();
  assert.equal(await page.locator(".render-preview").count(), 2);
  await page.getByText("Cancel", { exact: true }).first().click();
  await page.getByText("Cancelled", { exact: true }).waitFor();
  await manage.click();
  await side.getByText("Accounts").click();
  await side.getByText("Providers").click();
  await detail.getByLabel("Disconnect Work").click();
  await detail.getByText("Confirm removal").click();
  await detail.getByRole("alert").waitFor();
  await detail.getByRole("button", { name: /Environment/ }).click();
  await side.getByText("Accounts").click();
  await page.locator(".manager-list").getByText("YouTube").click();
  await detail
    .getByRole("button", { name: /Test channel 1/ })
    .first()
    .click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
  const state = await page.evaluate(() => window.studio.call("load"));
  assert.equal(state.youtubeId, "channel1");
  assert.notEqual(state.grokId, state.jobs[1].grokId);
  assert.ok(!JSON.stringify(state).includes("xai-test-second"));
  await page.getByText("Resume", { exact: true }).click();
  await page.getByText("Library", { exact: true }).click();
  await page.locator("video").evaluate((v) => v.play());
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 0,
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
  await page.getByText("Uploaded", { exact: true }).waitFor();
  console.log("Playback and mock OAuth auto-upload passed");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  for (const width of [320, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 780 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.locator("#change").fill("Make it blue");
  await page.getByText("Generate edit", { exact: true }).click();
  await page.getByText("Editing video…").waitFor();
  await page.getByText("Ready", { exact: true }).waitFor({ timeout: 5000 });
  await page.getByText("Library", { exact: true }).click();
  assert.equal(await page.locator("article video").count(), 2);
  console.log("Video editing passed");
  await page.getByText("Studio", { exact: true }).click();
  await page.getByLabel("Choose provider and model").click();
  assert.equal(
    await page.locator(".provider-list [aria-label='Google Flow']").count(),
    0,
  );
  await page.getByLabel("Add provider", { exact: true }).click();
  await page.locator(".manager-list").getByText("Google Flow").click();
  await page
    .getByRole("button", { name: "Sign in with Google", exact: true })
    .click();
  await detail.getByText("flow@example.com").waitFor();
  await page.getByText("Back to Studio").click();
  await page.locator(".model-trigger").click();
  await page.getByRole("button", { name: "Google Flow", exact: true }).click();
  const menu = page.locator(".model-menu");
  assert.equal(await menu.getByLabel("Duration").locator("button").count(), 8);
  await menu.getByLabel("Google AI plan").selectOption("Ultra");
  assert.equal(await menu.getByLabel("Duration").locator("button").count(), 13);
  await page.keyboard.press("Control+2");
  await menu.getByText("Add to favorites").click();
  await menu.getByLabel("Favorites", { exact: true }).click();
  assert.equal(await menu.getByText("Omni Flash 1.2").count(), 0);
  await menu.getByText("Veo 3.1 Lite").click();
  assert.equal(await menu.getByLabel("Duration").locator("button").count(), 3);
  assert.equal(await menu.getByText("Apply").count(), 0);
  await menu.getByText("6 sec", { exact: true }).click();
  await menu.getByText("16:9", { exact: true }).click();
  assert.match(
    await page.locator(".estimate").innerText(),
    /16:9 · 6s · 720p · Google Flow · Ultra/,
  );
  assert.match(
    await page.locator(".model-trigger").innerText(),
    /Veo 3.1 Lite/,
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
  await page.locator("#prompt").fill("Blue ocean");
  await page.locator(".generate").click();
  await app.evaluate(({ shell, clipboard }) => {
    clipboard.writeText = (text) => {
      globalThis.copied = text;
    };
    shell.openExternal = async (url) => {
      globalThis.opened = url;
    };
  });
  await page.getByText("Copy prompt and open Flow").click();
  await page.getByText("Copy prompt and open Flow").waitFor();
  writeFileSync(dir + "/clip.mp4", mp4);
  await page.locator("#flow-file").setInputFiles(dir + "/clip.mp4");
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(
    await app.evaluate(() => [globalThis.opened, globalThis.copied]),
    ["https://flow.google.com/", "Blue ocean"],
  );
  await page.getByText("Library", { exact: true }).click();
  assert.equal(await page.locator("article video").count(), 3);
  console.log("Flow plan limits, browser handoff and import passed");
  await page.getByText("Studio", { exact: true }).click();
  await manage.click();
  await page.getByPlaceholder("Search settings").fill("themes");
  await page.getByPlaceholder("Search settings").press("Enter");
  const appearance = page.locator(".theme-grid");
  await appearance.waitFor();
  for (const width of [320, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(".pref-scroll,.pref-sidebar,html"),
        ).every((el) => el.scrollWidth <= el.clientWidth),
      ),
    );
  }
  await page.getByRole("button", { name: "System", exact: true }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await page.locator("html:not(.dark)").waitFor();
  await appearance.getByLabel("Ocean").click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  assert.equal(await appearance.locator(".theme-tile").count(), 15);
  for (const name of [
    "Onyx & Gold",
    "Emerald Club",
    "Royal Sapphire",
    "Bordeaux",
    "Imperial Amethyst",
    "Copper Silk",
  ]) {
    await appearance.getByLabel(name).click();
    assert.equal(await page.locator("html").getAttribute("data-theme"), name);
  }
  await page.getByText("Create theme", { exact: true }).click();
  await page.getByLabel("Theme name").fill("Ink test");
  await page.getByText("Save theme").click();
  await page.getByText("Remove Ink test").click();
  await page
    .locator("#theme-file")
    .setInputFiles({
      name: "sample.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          appearance: "dark",
          name: "Imported",
          canvas: "#201c25",
          accent: "#efddaa",
        }),
      ),
    });
  await page.getByText("Remove Imported").click();
  await appearance.getByLabel("C Matrix").click();
  await page.getByLabel("Chat width").selectOption("Wide");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press("Escape");
  await page.locator("#prompt").waitFor();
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
  assert.equal(
    await reopened.locator("html").getAttribute("data-theme"),
    "C Matrix",
  );
  assert.equal(
    await reopened
      .locator(".dock")
      .evaluate((el) => getComputedStyle(el).maxWidth),
    "1120px",
  );
  console.log("Settings search, appearance modes and theme persistence passed");
  const after = await reopened.evaluate(() => window.studio.call("load"));
  for (const field of ["grok", "youtube", "grokId", "youtubeId", "flow"])
    assert.deepEqual(after[field], before[field]);
  assert.equal(after.googleReady, true);
  console.log("Encrypted accounts and selections survived restart");
  await reopened.setViewportSize({ width: 1280, height: 800 });
  await reopened
    .getByRole("button", { name: "My settings" })
    .or(reopened.getByRole("button", { name: "Settings", exact: true }))
    .first()
    .click();
  await reopened.getByRole("button", { name: /Providers/ }).click();
  await reopened.locator(".manager-list").getByText("Google Flow").click();
  await reopened.getByText("Disconnect Flow").click();
  await reopened.getByText("Sign in with Google", { exact: true }).waitFor();
  await reopened.getByText("Back to Studio").click();
  await reopened.locator(".model-trigger").click();
  await reopened.getByLabel("Favorites", { exact: true }).click();
  assert.equal(
    await reopened.locator(".model-list").getByText("Veo 3.1 Lite").count(),
    0,
  );
  assert.equal(
    await reopened.locator(".provider-list [aria-label='Google Flow']").count(),
    0,
  );
  console.log("Disconnected provider hidden in Studio and favorites");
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
