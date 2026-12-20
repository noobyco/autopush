import { app, shell } from "electron";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  rename,
  readdir,
  rm,
  stat,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);
const repo = "noobyco/autopush";
const releases = "https://github.com/" + repo + "/releases";
const { platform, arch } = process;
const assetName = {
  "linux-x64": "AutoPush-linux-x86_64.AppImage",
  "win32-x64": "AutoPush-win32-x64.exe",
  "darwin-arm64": "AutoPush-darwin-arm64.dmg",
  "darwin-x64": "AutoPush-darwin-x64.dmg",
}[platform + "-" + arch];

function newer(version, current) {
  const installed = current.split(".").map(Number);
  for (const [i, part] of version.split(".").map(Number).entries()) {
    if (part !== installed[i]) return part > installed[i];
  }
  return false;
}

async function verify(path, asset) {
  if ((await stat(path)).size !== asset.size)
    throw Error("Incomplete download. Download again.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if ("sha256:" + hash.digest("hex") !== asset.digest)
    throw Error("Update checksum mismatch. Download again.");
}

export function createUpdates(emit, blocked) {
  const dir = join(app.getPath("userData"), "updates");
  const current = app.getVersion();
  // Remove only this updater's completed installers after a successful upgrade.
  void readdir(dir)
    .then(async (names) => {
      for (const name of names) {
        const version = name.match(/^(\d+\.\d+\.\d+)-/)?.[1];
        if (
          version &&
          name === version + "-" + assetName &&
          !newer(version, current)
        )
          await rm(join(dir, name), { force: true });
      }
    })
    .catch(() => {});
  const manual =
    !app.isPackaged || (platform === "linux" && !process.env.APPIMAGE);
  let state = {
    current,
    platform,
    arch,
    manual,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    phase: "idle",
    progress: 0,
  };
  let asset, file, url;
  function publish(change) {
    state = { ...state, ...change };
    emit(state);
  }
  async function check() {
    publish({ phase: "checking", error: undefined });
    const response = await fetch(
      "https://api.github.com/repos/" + repo + "/releases/latest",
      {
        signal: AbortSignal.timeout(20000),
        headers: { "User-Agent": "AutoPush/" + current },
      },
    );
    if (!response.ok)
      throw Error(
        "GitHub update check failed (" +
          response.status +
          "). Try again later.",
      );
    const release = await response.json();
    if (
      release.draft ||
      release.prerelease ||
      !/^v\d+\.\d+\.\d+$/.test(release.tag_name)
    )
      throw Error("Invalid stable release.");
    const version = release.tag_name.slice(1);
    const checked = Date.now();
    if (!newer(version, current)) {
      publish({ phase: "current", checked, version: undefined });
      return;
    }
    const candidate = release.assets.find((a) => a.name === assetName);
    if (
      !candidate ||
      !/^sha256:[a-f0-9]{64}$/.test(candidate.digest) ||
      !(candidate.size > 0)
    )
      throw Error("No verified installer is available for this device yet.");
    asset = candidate;
    url = releases + "/download/v" + version + "/" + assetName;
    file = join(dir, version + "-" + assetName);
    const cached = await verify(file, asset).then(
      () => true,
      () => false,
    );
    publish({
      phase: cached ? "ready" : "available",
      version,
      checked,
      notes: release.body?.trim().slice(0, 16000),
      date: release.published_at,
      size: asset.size,
      progress: cached ? 100 : 0,
    });
  }
  async function download() {
    publish({ phase: "downloading", progress: 0, error: undefined });
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const part = file + ".part";
    await rm(part, { force: true });
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(30 * 60_000),
      });
      if (!res.ok || !res.body)
        throw Error("Unable to download installer. Try again.");
      let received = 0;
      await pipeline(
        res.body,
        async function* (stream) {
          for await (const chunk of stream) {
            received += chunk.length;
            if (received > asset.size)
              throw Error("Unexpected installer size.");
            const progress = Math.min(
              99,
              Math.floor((received * 100) / asset.size),
            );
            if (progress !== state.progress) publish({ progress });
            yield chunk;
          }
        },
        createWriteStream(part, { flags: "wx", mode: 0o600 }),
      );
      await verify(part, asset);
      await rename(part, file);
      publish({ phase: "ready", progress: 100 });
    } finally {
      await rm(part, { force: true });
    }
  }
  async function install() {
    publish({ phase: "installing", error: undefined });
    try {
      await verify(file, asset);
    } catch {
      publish({
        phase: "available",
        error: "Installer missing or changed. Download again.",
      });
      return;
    }
    if (manual) {
      shell.showItemInFolder(file);
      publish({ phase: "ready" });
      return;
    }
    if (blocked())
      throw Error(
        "Finish active jobs and account sync before restarting.",
      );
    await installRelease(file, asset, state.version, blocked);
    app.quit();
  }
  async function handle(action) {
    if (action === "reveal" && state.phase === "ready")
      shell.showItemInFolder(file);
    if (action === "notes")
      await shell.openExternal(
        releases + (state.version ? "/tag/v" + state.version : ""),
      );
    if (["checking", "downloading", "installing"].includes(state.phase))
      return state;
    try {
      if (action === "check" && state.phase !== "ready") await check();
      else if (action === "download" && state.phase === "available")
        await download();
      else if (action === "install" && state.phase === "ready") await install();
    } catch (e) {
      const phase = {
        checking: "error",
        downloading: "available",
        installing: "ready",
      }[state.phase];
      publish({
        phase: phase || state.phase,
        error:
          e.message === "fetch failed"
            ? "Could not reach GitHub. Check your connection."
            : e.message,
      });
    }
    return state;
  }
  return { handle, installing: () => state.phase === "installing" };
}

// Stage on the same volume as the installed application. Keep the old bundle
// until the new one is in place, including on read-only or locked volumes.
async function installRelease(file, asset, version, blocked) {
  if (platform === "win32") {
    const installer = spawn(file, ["/S", "--updated", "--force-run"], {
      detached: true,
      stdio: "ignore",
    });
    await new Promise((ok, fail) =>
      installer.once("spawn", ok).once("error", fail),
    );
    installer.unref();
    return;
  }
  const mac = platform === "darwin";
  const target = mac
    ? resolve(process.execPath, "../../..")
    : process.env.APPIMAGE;
  const temp = await mkdtemp(join(dirname(target), ".autopush-update-"));
  const next = join(temp, mac ? "AutoPush.app" : "AutoPush.AppImage");
  const previous = join(temp, "previous");
  let keepBackup = false;
  try {
    if (mac) {
      const mount = join(temp, "image");
      await execute("/usr/bin/hdiutil", [
        "attach",
        "-readonly",
        "-nobrowse",
        "-mountpoint",
        mount,
        file,
      ]);
      try {
        await execute("/usr/bin/ditto", [join(mount, "AutoPush.app"), next]);
      } finally {
        await execute("/usr/bin/hdiutil", ["detach", mount]);
      }
      const plist = join(next, "Contents/Info.plist");
      const { stdout } = await execute("/usr/bin/defaults", [
        "read",
        plist,
        "CFBundleShortVersionString",
      ]);
      if (stdout.trim() !== version) throw Error("Installer version mismatch.");
      await execute("/usr/bin/codesign", ["--verify", "--deep", next]);
    } else {
      await copyFile(file, next);
      await verify(next, asset);
      await chmod(next, 0o755);
    }
    if (blocked()) throw Error("Finish active work before restarting.");
    if (!mac) {
      // A single rename replaces the executable atomically, even while mounted.
      await rename(next, target);
      app.relaunch({ execPath: target, args: [] });
      return;
    }
    await rename(target, previous);
    keepBackup = true;
    try {
      await rename(next, target);
      app.relaunch({ execPath: process.execPath, args: [] });
    } catch (error) {
      await rename(target, next).catch(() => {});
      await rename(previous, target);
      throw error;
    }
    keepBackup = false;
  } finally {
    if (!keepBackup)
      await rm(temp, { recursive: true, force: true }).catch(() => {});
  }
}
