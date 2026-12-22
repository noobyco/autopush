import { createUpdates } from "./updates.mjs";
import { randomUUID } from "node:crypto";
import { copyFile, stat } from "node:fs/promises";
import {
  app,
  BrowserWindow,
  Notification,
  Menu,
  nativeImage,
  clipboard,
  ipcMain,
  shell,
  dialog,
  protocol,
  safeStorage,
  session,
} from "electron";
import { dirname, join, resolve } from "node:path";
import { cpus, freemem, homedir, totalmem } from "node:os";
import { clipResponse } from "./clip-response.mjs";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statfsSync,
} from "node:fs";
import {
  generate,
  connect,
  upload,
  inspectKey,
  revokeGoogle,
} from "./providers.mjs";
import { desktopClient } from "./google.mjs";
import { apiUrl, createApiClient, validateApiUrl } from "./api.mjs";
import { uploadthingToken } from "./token.mjs";
import { clipKey, createStore, remoteStore, vaultKey } from "./cloud.mjs";
import {
  createBackup,
  fetchClip,
  mergeChats,
  mergeSaved,
  saveProfilePhoto,
  pullBackup,
  pullSession,
  pushBackup,
  sessionRecord,
} from "./backup.mjs";
import { createDownloads } from "./downloads.mjs";
import {
  cleanChats,
  isActive,
  storedLibrary,
  validJobId,
} from "./library.mjs";
import {
  addDeletion,
  createStorage,
  isUnsaved,
  signOutLoss,
} from "./storage.mjs";
import { normalizeEmail, unpackVault } from "./crypto.mjs";
import { isFileInside, menuTemplate } from "./window.mjs";
import { completeReset, requestReset } from "./recovery.mjs";
import { mailConfig, sendMail, welcomeMessage } from "./mail.mjs";
import { createEdit, createJobs, publishing } from "./jobs.mjs";
import {
  createSyncTimer,
  DRAFT_SYNC_DELAY,
  SYNC_DELAY,
  workspaceOutline,
} from "./sync-timer.mjs";

import {
  profiles,
  prune,
  expiration,
  storedProfiles,
  summary,
  add,
  change,
  grokProfile,
  apiProfile,
  jobAccounts,
} from "./accounts.mjs";
if (
  process.platform === "linux" &&
  /hyprland|sway|omarchy/i.test(process.env.XDG_CURRENT_DESKTOP || "") &&
  ["", "basic"].includes(app.commandLine.getSwitchValue("password-store"))
) {
  app.commandLine.appendSwitch("password-store", "gnome-libsecret");
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "clip",
      privileges: { standard: true, secure: true, stream: true },
    },
  ]);
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      dialog.showErrorBox("AutoPush", e.message);
      app.quit();
    });
}
// Actions that only read, or save drafts, do not wait for the startup restore.
const IMMEDIATE_ACTIONS = new Set([
  "load",
  "workspace",
  "stats",
  "checkGrok",
  "checkProviders",
  "show",
  "watch",
  "clipFullscreen",
  "saveClip",
  "sendClip",
]);
function vaultFrom(auth) {
  return typeof auth.vault === "string" && auth.vault
    ? Buffer.from(auth.vault, "base64")
    : null;
}
async function start() {
  const root = app.getPath("userData"),
    folder = join(root, "clips");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(root, "studio.json"),
    vault = join(root, "credentials");
  function write(path, data) {
    writeFileSync(path + ".tmp", data, { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
  const secure =
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== "linux" ||
      safeStorage.getSelectedStorageBackend() !== "basic_text");
  const saved =
    secure && existsSync(vault)
      ? JSON.parse(safeStorage.decryptString(readFileSync(vault)))
      : {};
  const envKey = process.env.XAI_API_KEY?.trim();
  const envId = envKey && grokProfile(envKey, "Environment").id;
  let accounts = profiles(
    saved,
    saved.environmentId === envId ? envKey : undefined,
  );
  function setAccounts(next) {
    if (secure)
      write(
        vault,
        safeStorage.encryptString(JSON.stringify(storedProfiles(next))),
      );
    const previous = accounts.cloud?.email;
    accounts = next;
    // Videos of one account must never be written for another, or signed out.
    if (accounts.cloud?.email !== previous) {
      downloads.stop();
      storage = createStorage();
    }
    recordOwner();
  }
  // Losing a session keeps the library here, so remember whose it is.
  function recordOwner() {
    const email = accounts.cloud?.email;
    if (email && state.owner !== email) {
      state.owner = email;
      write(file, JSON.stringify(state));
    }
  }
  const apiFile = join(app.getAppPath(), "api.json");
  let backendUrl = "";
  try {
    if (app.isPackaged) {
      backendUrl = existsSync(apiFile)
        ? validateApiUrl(JSON.parse(readFileSync(apiFile, "utf8")).url, {
            allowLoopback: false,
          })
        : "";
    } else {
      backendUrl =
        apiUrl(process.env) ||
        (existsSync(apiFile)
          ? validateApiUrl(JSON.parse(readFileSync(apiFile, "utf8")).url)
          : "");
    }
  } catch {
    backendUrl = "";
  }
  const api = createApiClient(backendUrl, () => accounts.cloud?.token || "", {
    allowLoopback: !app.isPackaged,
  });
  const configFile = join(root, "google-desktop");
  const registration = join(app.getAppPath(), "google-desktop.json");
  let remoteGoogle = null;
  let googleClient =
    app.isPackaged || api.ready
      ? undefined
      : (desktopClient(process.env) ??
        (existsSync(registration)
          ? JSON.parse(readFileSync(registration, "utf8"))
          : undefined) ??
        (secure && existsSync(configFile)
          ? JSON.parse(safeStorage.decryptString(readFileSync(configFile)))
          : accounts.youtube[0]?.client));
  const utFile = join(app.getAppPath(), "uploadthing.json");
  const mailFile = join(app.getAppPath(), "mail.json");
  if (!app.isPackaged && !api.ready && existsSync(mailFile)) {
    const mail = JSON.parse(readFileSync(mailFile, "utf8"));
    if (mail.RESEND_API_KEY && !process.env.RESEND_API_KEY)
      process.env.RESEND_API_KEY = mail.RESEND_API_KEY;
    if (mail.AUTOPUSH_MAIL_FROM && !process.env.AUTOPUSH_MAIL_FROM)
      process.env.AUTOPUSH_MAIL_FROM = mail.AUTOPUSH_MAIL_FROM;
  }
  const token =
    app.isPackaged || api.ready
      ? undefined
      : (uploadthingToken(process.env) ??
        (existsSync(utFile)
          ? JSON.parse(readFileSync(utFile, "utf8")).token
          : undefined));
  const store = createStore({
    apiUrl: api.ready ? api.baseUrl : undefined,
    getToken: () => accounts.cloud?.token || "",
    dir:
      app.isPackaged || api.ready
        ? undefined
        : process.env.AUTOPUSH_CLOUD_DIR ||
          (token ? undefined : join(homedir(), ".autopush-library")),
    token,
  });
  let syncing = false;
  let syncError = "";
  const syncTimer = createSyncTimer(() => void backupNow());
  let backupPending = false;
  // Backups, restores and photo changes take turns: only one runs at a time.
  let syncDone = Promise.resolve();
  let releaseSync = () => {};
  function beginSync() {
    syncing = true;
    ({ promise: syncDone, resolve: releaseSync } = Promise.withResolvers());
  }
  async function syncIdle() {
    while (syncing) {
      await syncDone;
    }
  }
  let started = false;
  let restoring = false;
  // Counts how often the library was replaced here, so the interface can tell
  // whether its copy is current.
  let revision = 0;
  let wipedRevision = 0;
  let clipIds = new Map();
  let encryptedClips = new Set();
  let storage = createStorage();
  const downloads = createDownloads({
    fetchClip: (id) =>
      fetchClip(
        store,
        accounts.cloud,
        id,
        clipIds.get(id),
        encryptedClips.has(id),
      ),
    isNeeded: (id) =>
      jobs.some((job) => job.id === id && job.local && !existsSync(path(job))),
    write: (id, bytes) => write(path({ id }), bytes),
    onError: (error) => {
      if (handleAuthError(error)) {
        sendUpdate();
      } else {
        console.warn("Could not download video:", error.message);
      }
    },
    onChange: () => {
      sendUpdate();
      void run();
    },
  });
  function expire() {
    const next = prune(accounts);
    if (next === accounts) return false;
    setAccounts(next);
    return true;
  }
  const currentChannel = () =>
    accounts.youtube.find((p) => p.id === accounts.youtubeId);
  const state = storedLibrary(
    existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {},
  );
  const jobs = state.jobs;
  recordOwner();
  expire();
  // True until this computer has merged the cloud library at least once.
  let restoreNeeded = store.ready && !!accounts.cloud;
  const clipsRoot = resolve(folder);
  const path = (j) => {
    if (!validJobId(j?.id)) throw Error("Invalid job id.");
    const resolved = resolve(clipsRoot, j.id + ".mp4");
    if (dirname(resolved) !== clipsRoot) throw Error("Invalid job path.");
    return resolved;
  };
  function handleAuthError(error) {
    if (error?.status === 401 && accounts.cloud?.token) {
      const next = { ...accounts, cloud: undefined };
      setAccounts(
        profiles(
          storedProfiles(next),
          next.environmentId === envId ? envKey : undefined,
        ),
      );
      syncError = "Your session expired or was revoked. Please sign in again.";
      return true;
    }
    return false;
  }
  // Ignore errors from requests that belong to a previous session.
  function syncFailed(error, token) {
    if (accounts.cloud?.token === token && !handleAuthError(error)) {
      syncError = error.message;
    }
  }
  // Why the file of a saved video is absent, or undefined if it is there.
  function downloadState(job) {
    if (!job.local || existsSync(path(job))) {
      return undefined;
    }
    return downloads.state(job.id) || (restoring ? "pending" : "failed");
  }
  function requireClip(job) {
    const download = downloadState(job);
    if (download) {
      throw Error(
        download === "pending"
          ? "This video is still downloading from the cloud. Try again in a moment."
          : "This video is not on this computer. Use Restore from cloud to download it again.",
      );
    }
  }
  // The stored video a queued job has to read, if any.
  function inputClip(job) {
    if (job.local) {
      return job;
    }
    return job.sourceId && !job.request
      ? jobs.find((item) => item.id === job.sourceId)
      : undefined;
  }
  function waitsForClip(job) {
    const clip = inputClip(job);
    return !!clip && downloadState(clip) === "pending";
  }
  // Usage is only informative: a failed request keeps the last known numbers.
  async function refreshUsage() {
    const current = storage;
    const before = current.usage;
    if (!accounts.cloud || !store.usage) {
      return;
    }
    try {
      const usage = await store.usage();
      // A backup that finished meanwhile has reported newer numbers.
      if (current.usage === before) {
        current.usage = usage;
        sendUpdate();
      }
    } catch (error) {
      console.warn("Could not read storage usage:", error.message);
    }
  }
  function storageSnapshot() {
    const unsaved = accounts.cloud
      ? jobs.filter((job) => isUnsaved(storage, job, path))
      : [];
    return {
      storage: storage.usage,
      unsaved: unsaved.length,
      cloudFull: unsaved.some((job) => storage.waiting.has(job.id)),
    };
  }
  const grokChecks = new Map();
  const providerChecks = new Map();
  const providerKey = (provider, id) => (id ? `${provider}:${id}` : "");
  const snapshot = () => ({
    grokCheck: grokChecks.get(accounts.grokId),
    providerChecks: {
      grok: providerChecks.get(providerKey("grok", accounts.grokId)),
      synthesia: providerChecks.get(providerKey("synthesia", accounts.synthesiaId)),
      ltx: providerChecks.get(providerKey("ltx", accounts.ltxId)),
    },
    secure,
    hasEnvironmentKey: !!envId && !accounts.grok.some((g) => g.id === envId),
    googleReady: !!(googleClient || remoteGoogle?.ready),
    googleRequiresSession: api.ready,
    cloudReady: store.ready,
    mailReady: api.ready || mailConfig().ready,
    syncing,
    syncError,
    restoring,
    restored: revision,
    wiped: wipedRevision,
    ...storageSnapshot(),
    chats: state.chats,
    saved: state.saved,
    activeChat: state.activeChat,
    ...summary(accounts),
    paused: state.paused,
    jobs: jobs.map(({ session, request, ...j }) => {
      const download = downloadState(j);
      const channel = accounts.youtube.find((p) => p.id === j.channel);
      return {
        ...j,
        // Name the channel an upload really goes to, not the one the job claims.
        ...(channel ? { channelName: channel.name } : {}),
        ...(download ? { local: false, download } : {}),
        resuming: !!request,
        uploadStarted: !!session,
      };
    }),
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      menuTemplate({
        packaged: app.isPackaged,
        mac: process.platform === "darwin",
      }),
    ),
  );
  const win = new BrowserWindow({
    width: 1260,
    height: 876,
    minWidth: 340,
    minHeight: 520,
    backgroundColor: "#101014",
    autoHideMenuBar: true,
    icon: join(import.meta.dirname, "brand/logo.png"),
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  app.on("second-instance", () => {
    win.restore();
    win.focus();
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) =>
    cb(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
  // For a page opened from a file, 'self' in its CSP covers every local file.
  const dist = join(import.meta.dirname, "../dist");
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["file://*/*"] },
    ({ url }, done) => done({ cancel: !isFileInside(url, dist) }),
  );
  protocol.handle("clip", (req) => {
    const job = jobs.find(
      (j) => validJobId(j.id) && j.id === new URL(req.url).hostname && j.local,
    );
    return job
      ? clipResponse(req, path(job))
      : new Response(null, { status: 404 });
  });
  function sendUpdate() {
    if (!win.isDestroyed()) win.webContents.send("update", snapshot());
  }
  function applyRestored(restored) {
    // Other accounts may have been connected while the library was restored.
    setAccounts(profiles({ ...accounts, cloud: restored.accounts.cloud }));
    state.chats = restored.chats;
    state.saved = restored.saved;
    state.activeChat = restored.activeChat;
    jobs.splice(0, jobs.length, ...restored.jobs);
    revision++;
    restoreNeeded = false;
    clipIds = restored.clips;
    encryptedClips = restored.encryptedClips;
    storage.backedUp = restored.backedUp;
    void refreshUsage();
    void downloads.start(
      jobs
        .filter((job) => job.local && !existsSync(path(job)))
        .map((job) => job.id),
    );
  }
  // Call only between beginSync and finishSync.
  async function pullLibrary() {
    const cloud = accounts.cloud;
    restoring = true;
    sendUpdate();
    try {
      const restored = await pullSession(store, accounts, state);
      // Signing out meanwhile must not bring the library back.
      if (restored && accounts.cloud === cloud) {
        applyRestored(restored);
        write(file, JSON.stringify(state));
      }
    } finally {
      restoring = false;
      void run();
    }
  }
  async function restoreCloud() {
    await syncIdle();
    if (!store.ready || !accounts.cloud) return;
    const { token } = accounts.cloud;
    beginSync();
    try {
      await pullLibrary();
    } catch (error) {
      syncFailed(error, token);
    } finally {
      finishSync();
    }
  }
  async function refreshGoogle() {
    if (!api.ready) {
      return;
    }
    remoteGoogle = await api.googleConfig().catch(() => null);
    if (remoteGoogle?.ready && remoteGoogle?.clientId) {
      googleClient = { client_id: remoteGoogle.clientId, remote: true };
    }
    sendUpdate();
  }
  // Keeps state.deletions: those videos may still have to leave the cloud.
  function wipeLocalLibrary() {
    for (const name of readdirSync(folder))
      rmSync(join(folder, name), { force: true });
    jobs.splice(0, jobs.length);
    state.chats = [];
    state.saved = [];
    state.activeChat = "legacy";
    state.owner = undefined;
    revision++;
    wipedRevision = revision;
  }
  function forgetLibrary() {
    wipeLocalLibrary();
    setAccounts(profiles({}));
  }
  function queueBackup(delay = SYNC_DELAY) {
    if (!store.ready || !accounts.cloud) return;
    syncTimer.schedule(delay);
  }
  function finishSync() {
    syncing = false;
    releaseSync();
    if (backupPending) {
      backupPending = false;
      queueBackup();
    }
    if (!win.isDestroyed()) win.webContents.send("update", snapshot());
  }
  async function backupNow() {
    if (!store.ready || !accounts.cloud) return;
    if (syncing) {
      backupPending = true;
      return;
    }
    const { token } = accounts.cloud;
    beginSync();
    syncError = "";
    if (!win.isDestroyed()) win.webContents.send("update", snapshot());
    try {
      // If the last restore failed, pushing now could overwrite newer cloud data.
      if (restoreNeeded) {
        await pullLibrary();
      }
      const cloud = accounts.cloud;
      const pushed = await pushBackup(store, accounts, state, path, storage);
      if (
        pushed &&
        accounts.cloud === cloud &&
        (pushed.photo !== cloud.photo || pushed.clipSecret !== cloud.clipSecret)
      ) {
        setAccounts({ ...accounts, cloud: { ...cloud, ...pushed } });
      }
    } catch (error) {
      syncFailed(error, token);
    } finally {
      finishSync();
    }
  }
  function save(syncDelay = SYNC_DELAY) {
    write(file, JSON.stringify(state));
    if (!win.isDestroyed()) win.webContents.send("update", snapshot());
    queueBackup(syncDelay);
  }
  let busy = false;
  async function run() {
    if (busy || !started) return;
    busy = true;
    try {
      while (!state.paused) {
        const j = jobs.findLast(
          (j) => j.state === "Queued" && !waitsForClip(j),
        );
        if (!j) break;
        try {
          expire();
          let provider;
          try {
            ({ provider } = jobAccounts(accounts, j));
          } catch (error) {
            state.paused = true;
            j.error = error.message;
            save();
            break;
          }
          delete j.error;
          const clip = inputClip(j);
          if (clip) {
            requireClip(clip);
          }
          if (!j.local) {
            j.state = "Generating";
            save();
            await generate(
              j,
              provider.key,
              save,
              path(j),
              j.sourceId && !j.request ? path({ id: j.sourceId }) : undefined,
            );
            j.local = true;
            rmSync(path(j) + ".image", { force: true });
          }
          if (j.channel) {
            j.state = "Uploading";
            save();
            expire();
            const { youtube } = jobAccounts(accounts, j);
            j.video = await upload(j, youtube, path(j), save, api);
            if (!j.video)
              throw Error("Upload result unclear. Check YouTube Studio.");
            delete j.session;
          }
          j.state = j.video ? "Uploaded" : "Ready";
        } catch (e) {
          handleAuthError(e);
          j.state = "Failed";
          j.error = e.message;
        }
        save();
      }
    } finally {
      busy = false;
    }
  }
  for (const j of jobs) {
    if (
      !j.local &&
      !j.grokId &&
      (saved.key || accounts.grok.length === 1)
    ) {
      j.grokId = accounts.grok[0].id;
      j.grokName = accounts.grok[0].name;
    }
    if (["Generating", "Uploading"].includes(j.state)) {
      if (j.state === "Generating" && !j.request) {
        j.state = "Failed";
        j.error =
          "Interrupted before confirmation. Check provider usage before generating again.";
      } else j.state = "Queued";
    }
  }
  if (
    jobs.some(
      (j) =>
        j.state === "Queued" &&
        ((!j.local && !accounts.grok.some((p) => p.id === j.grokId)) ||
          (j.channel && !accounts.youtube.some((p) => p.id === j.channel))),
    )
  )
    state.paused = true;
  setInterval(() => {
    if (expire()) save();
  }, 15000).unref();
  let connecting = false;
  const updates = createUpdates(
    (value) => {
      if (!win.isDestroyed()) win.webContents.send("app-update", value);
    },
    () => busy || syncing || connecting || jobs.some(j =>
      ["Generating", "Uploading"].includes(j.state)),
  );
  ipcMain.handle("app-update", (event, action) => {
    if (event.senderFrame !== win.webContents.mainFrame) throw Error("Invalid frame");
    return updates.handle(action);
  });
  ipcMain.on("drag-clip", (event, id) => {
    if (event.senderFrame !== win.webContents.mainFrame) return;
    const job = jobs.find(item => item.id === id && item.local);
    if (!job || !existsSync(path(job))) return;
    event.sender.startDrag({
      file: path(job),
      icon: nativeImage.createFromPath(join(import.meta.dirname, "brand/logo.png")).resize({ width: 40 }),
    });
  });
  ipcMain.handle("studio", async (event, action, v) => {
    if (event.senderFrame !== win.webContents.mainFrame)
      throw Error("Invalid frame");
    if (updates.installing()) throw Error("Update in progress.");
    if (action === "copyAppDetails" && typeof v === "string") {
      clipboard.writeText(v.slice(0, 512));
      return;
    }
    if (action === "notifyJob") {
      const job = jobs.find(j => j.id === v && ["Ready", "Uploaded", "Failed"].includes(j.state));
      if (job && !win.isFocused() && Notification.isSupported()) {
        const alert = new Notification({
          title: "AutoPush",
          body: { Ready: "Your video is ready.", Uploaded: "YouTube upload complete.", Failed: "A video job needs attention." }[job.state],
        });
        alert.on("click", () => { if (!win.isDestroyed()) { win.show(); win.focus(); } });
        alert.show();
      }
      return;
    }
    if (!IMMEDIATE_ACTIONS.has(action)) {
      // A restore replaces the job objects that these actions change.
      await startup;
    }
    if (expire()) save();
    if (
      ["key", "connect", "connectEnvironment"].includes(action) &&
      !secure
    )
      throw Error(
        "Unlock the system keyring and restart AutoPush to save accounts.",
      );
    const j = jobs.find((j) => j.id === v?.id);
    let syncDelay = SYNC_DELAY;
    switch (action) {
      case "load":
        return snapshot();
      case "checkGrok": {
        const profile = accounts.grok.find((item) => item.id === accounts.grokId);
        if (!profile || grokChecks.get(profile.id)?.pending) return snapshot();
        const ck = providerKey("grok", profile.id);
        grokChecks.set(profile.id, { pending: true });
        providerChecks.set(ck, { pending: true });
        win.webContents.send("update", snapshot());
        try {
          const result = await inspectKey("grok", profile.key);
          const check = { authenticated: true, details: result.details, checkedAt: Date.now() };
          grokChecks.set(profile.id, check);
          providerChecks.set(ck, check);
        } catch (error) {
          const check = { error: error.message, checkedAt: Date.now() };
          grokChecks.set(profile.id, check);
          providerChecks.set(ck, check);
        }
        if (!win.isDestroyed()) win.webContents.send("update", snapshot());
        return snapshot();
      }
      case "checkProviders": {
        const targets = [
          ["grok", accounts.grok.find((item) => item.id === accounts.grokId)],
          ["synthesia", accounts.synthesia.find((item) => item.id === accounts.synthesiaId)],
          ["ltx", accounts.ltx.find((item) => item.id === accounts.ltxId)],
        ].filter(([, p]) => !!p);
        if (!targets.length) return snapshot();
        for (const [prov, profile] of targets) {
          const ck = providerKey(prov, profile.id);
          if (!providerChecks.get(ck)?.pending) {
            providerChecks.set(ck, { ...providerChecks.get(ck), pending: true });
            if (prov === "grok") grokChecks.set(profile.id, { ...grokChecks.get(profile.id), pending: true });
          }
        }
        win.webContents.send("update", snapshot());
        await Promise.all(
          targets.map(async ([prov, profile]) => {
            const ck = providerKey(prov, profile.id);
            try {
              const result = await inspectKey(prov, profile.key);
              const check = { authenticated: true, details: result.details, checkedAt: Date.now() };
              providerChecks.set(ck, check);
              if (prov === "grok") grokChecks.set(profile.id, check);
            } catch (error) {
              const check = { error: error.message, checkedAt: Date.now() };
              providerChecks.set(ck, check);
              if (prov === "grok") grokChecks.set(profile.id, check);
            }
          }),
        );
        if (!win.isDestroyed()) win.webContents.send("update", snapshot());
        return snapshot();
      }
      case "connectEnvironment": {
        if (!envKey) throw Error("No environment key found.");
        const result = await inspectKey("grok", envKey);
        const check = { authenticated: true, details: result.details, checkedAt: Date.now() };
        grokChecks.set(envId, check);
        providerChecks.set(providerKey("grok", envId), check);
        setAccounts(
          profiles(
            {
              ...storedProfiles(accounts),
              environmentId: envId,
              grokId: envId,
            },
            envKey,
          ),
        );
        break;
      }
      case "key": {
        const key = v.key.trim();
        const provider = ["synthesia", "ltx"].includes(v.provider) ? v.provider : "grok";
        const inspected = await inspectKey(provider, key);
        const name = inspected.name || provider[0].toUpperCase() + provider.slice(1);
        const profile = provider === "grok" ? grokProfile(key, name) : apiProfile(key, provider, name);
        setAccounts(add(accounts, provider, profile));
        const check = { authenticated: true, details: inspected.details, checkedAt: Date.now() };
        providerChecks.set(providerKey(provider, profile.id), check);
        if (provider === "grok") grokChecks.set(profile.id, check);
        break;
      }
      case "switch":
      case "disconnect": {
        const removed =
          action === "disconnect" &&
          v.provider === "youtube" &&
          accounts.youtube.find((p) => p.id === v.id);
        setAccounts(change(accounts, v, action === "disconnect", jobs));
        if (removed) {
          void revokeGoogle(removed.refresh).catch((error) =>
            console.warn("Could not revoke YouTube access:", error.message),
          );
        }
        break;
      }
      case "connect": {
        if (connecting) throw Error("Sign-in already pending.");
        connecting = true;
        try {
          expiration(v.term);
          if (api.ready) {
            if (!accounts.cloud?.token)
              throw Error(
                "Sign in to your AutoPush account before connecting YouTube.",
              );
            remoteGoogle = await api.googleConfig();
            if (!remoteGoogle?.ready || !remoteGoogle?.clientId)
              throw Error("Google sign-in is unavailable on the server.");
            googleClient = { client_id: remoteGoogle.clientId, remote: true };
          }
          if (!googleClient)
            throw Error("Google sign-in is unavailable in this build.");
          const account = await connect(
            googleClient,
            (url) => shell.openExternal(url),
            api,
          );
          setAccounts(
            add(accounts, "youtube", {
              ...account,
              expiresAt: expiration(v.term),
            }),
          );
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        } catch (e) {
          handleAuthError(e);
          throw e;
        } finally {
          connecting = false;
        }
        break;
      }
      case "enqueue": {
        const selectedProvider = v.provider || "grok";
        const selectedId = v.providerId || v.grokId;
        if (!selectedId || selectedId !== accounts[selectedProvider + "Id"])
          throw Error("Select a provider account and confirm again.");
        {
          if (v.sourceId && v.frame)
            throw Error("Cannot combine video and image.");
          const source = jobs.find((item) => item.id === v.sourceId);
          if (source) {
            requireClip(source);
          }
          const batch = v.sourceId
            ? [
                createEdit(v, source),
              ]
            : createJobs(v, currentChannel());
          const grok = accounts.grok.find((p) => p.id === v.grokId);
          for (const job of batch) {
            if (typeof v.chatId === "string" && v.chatId.length <= 64)
              job.chatId = v.chatId;
            job.provider = selectedProvider;
            job.providerId = selectedId;
            job.grokId = selectedProvider === "grok" ? selectedId : undefined;
            job.grokName = accounts[selectedProvider].find((p) => p.id === selectedId)?.name;
          }
          if (v.frame) {
            const { bytes, type, ratio } = v.frame;
            if (
              !(bytes instanceof Uint8Array) ||
              !bytes.length ||
              bytes.length > 4194304 ||
              !["image/jpeg", "image/png"].includes(type) ||
              !/^\d+:\d+$/.test(ratio)
            )
              throw Error("Invalid first frame.");
            for (const job of batch) {
              job.image = type;
              job.aspect_ratio = ratio;
              write(path(job) + ".image", bytes);
            }
          }
          jobs.unshift(...batch.reverse());
        }
        break;
      }
      case "pause":
        state.paused = !state.paused;
        break;
      case "retry":
        if (j?.state !== "Failed") throw Error("Job unavailable.");
        jobAccounts(accounts, j);
        j.state = "Queued";
        delete j.error;
        break;
      case "publish":
        if (
          !j?.local ||
          j.video ||
          j.session ||
          !["Ready", "Failed"].includes(j.state)
        )
          throw Error("Upload unavailable.");
        Object.assign(j, publishing(v, currentChannel()), {
          state: "Queued",
          error: undefined,
        });
        break;
      case "cancel":
        if (j?.state !== "Queued" || j.session)
          throw Error("Already in progress.");
        rmSync(path(j) + ".image", { force: true });
        j.state = j.local ? "Ready" : "Cancelled";
        delete j.channel;
        break;
      case "delete":
        if (
          jobs.some(
            (item) =>
              item.sourceId === j?.id &&
              ["Queued", "Generating"].includes(item.state),
          )
        )
          throw Error(
            "Wait for the edit to finish before deleting its source.",
          );
        if (
          !j ||
          !["Ready", "Cancelled", "Failed", "Uploaded"].includes(
            j.state,
          )
        )
          throw Error("Job in progress.");
        rmSync(path(j) + ".image", { force: true });
        rmSync(path(j), { force: true });
        rmSync(path(j) + ".part", { force: true });
        jobs.splice(jobs.indexOf(j), 1);
        if (state.owner) {
          addDeletion(state, state.owner, j.id);
        }
        if (store.ready && accounts.cloud) {
          // Frees the space now. The next sync repeats it, so it may fail here.
          void store
            .remove(clipKey(accounts.cloud.email, j.id))
            .then(refreshUsage, () => {});
        }
        break;
      case "workspace": {
        if (typeof v?.restored === "number" && v.restored !== revision) {
          // Sent before the last sign-out: it belongs to the removed library.
          if (v.restored < wipedRevision) {
            return snapshot();
          }
          // The interface has not adopted the latest restore yet.
          if (Array.isArray(v.chats)) {
            state.chats = mergeChats(cleanChats(v.chats, 200), state.chats);
          }
          if (Array.isArray(v.saved)) {
            state.saved = mergeSaved(state.saved, v.saved);
          }
          break;
        }
        const outline = workspaceOutline(state);
        if (
          Array.isArray(v?.chats) &&
          (v.chats.length || !state.chats.length || !accounts.cloud)
        )
          state.chats = cleanChats(v.chats, 200);
        if (
          Array.isArray(v?.saved) &&
          (v.saved.length || !state.saved.length || !accounts.cloud)
        )
          state.saved = v.saved
            .filter((p) => typeof p === "string")
            .slice(0, 100);
        if (typeof v?.activeChat === "string" && v.activeChat.length <= 64)
          state.activeChat = v.activeChat;
        if (workspaceOutline(state) === outline) {
          syncDelay = DRAFT_SYNC_DELAY;
        }
        break;
      }
      case "register":
      case "login": {
        if (!secure)
          throw Error(
            "Unlock the system keyring and restart AutoPush to save your account.",
          );
        if (!store.ready)
          throw Error("Cloud backup is unavailable in this build.");
        if (jobs.some(isActive))
          throw Error("Finish or pause in-progress jobs before signing in.");
        // This library belongs to another account, so it must not be merged.
        // It is removed instead, once the user has accepted what that deletes.
        const replaces =
          !!state.owner && state.owner !== normalizeEmail(v.email);
        if (replaces) {
          const discard = signOutLoss(storage, jobs, path, v.discard);
          if (discard || !Number.isInteger(v.discard)) {
            return { ...snapshot(), discard, owner: state.owner };
          }
        }
        const own = replaces
          ? {
              accounts: profiles({}),
              state: { jobs: [], deletions: state.deletions },
            }
          : { accounts, state };
        let cloud, restored;
        if (api.ready && action === "register") {
          const auth = await api.register({
            email: v.email,
            name: v.name,
            password: v.password,
          });
          const blob =
            vaultFrom(auth) ||
            (await remoteStore(api.baseUrl, () => auth.token).get(
              vaultKey(auth.email),
            ));
          const { salt, key } = unpackVault(blob, v.password);
          cloud = sessionRecord(auth.email, auth.name, salt, key, auth.token);
        } else if (api.ready) {
          const auth = await api.login({
            email: v.email,
            password: v.password,
          });
          restored = await pullBackup(
            remoteStore(api.baseUrl, () => auth.token),
            v.password,
            auth.email,
            auth.name,
            own.accounts,
            own.state,
            auth.token,
            vaultFrom(auth),
          );
        } else {
          const account = [store, v.password, v.email, v.name];
          if (action === "register") {
            cloud = await createBackup(...account, own.accounts, own.state);
          } else {
            restored = await pullBackup(...account, own.accounts, own.state);
          }
        }
        if (replaces) {
          // The user accepted what was here before the server answered.
          if (
            jobs.some(isActive) ||
            signOutLoss(storage, jobs, path, v.discard)
          ) {
            throw Error("Your library changed. Try signing in again.");
          }
          forgetLibrary();
        }
        if (restored) {
          applyRestored(restored);
          break;
        }
        setAccounts({ ...accounts, cloud });
        restoreNeeded = false;
        if (!api.ready) {
          try {
            await sendMail({
              to: cloud.email,
              ...welcomeMessage(cloud.email, cloud.name),
            });
          } catch (error) {
            syncError = error.message;
          }
        }
        break;
      }
      case "logout": {
        // The last backup can end an expired session, which resets `storage`.
        const current = storage;
        const loss = () => signOutLoss(current, jobs, path, v?.discard);
        // Signing out wipes local data, so send anything still waiting to sync.
        if (syncTimer.pending() || backupPending || loss()) {
          await syncIdle();
          syncTimer.cancel();
          await backupNow();
        }
        // Refused: the caller has to accept losing this many videos.
        const discard = loss();
        if (discard) {
          return { ...snapshot(), discard };
        }
        const token = accounts.cloud?.token;
        forgetLibrary();
        syncError = "";
        if (api.ready && token) {
          void api
            .logout(token)
            .catch((error) =>
              console.warn("Could not end the session:", error.message),
            );
        }
        break;
      }
      case "recover":
        if (api.ready) await api.recover(v.email);
        else await requestReset(store, v.email);
        return snapshot();
      case "reset":
        if (api.ready)
          await api.reset({
            email: v.email,
            code: v.code,
            password: v.password,
          });
        else await completeReset(store, v.email, v.code, v.password);
        return snapshot();
      case "profilePhoto": {
        const cloud = accounts.cloud;
        if (!cloud || !store.ready) throw Error("Sign in to update your photo.");
        let photo = null;
        if (!v?.remove) {
          const result = await dialog.showOpenDialog(win, {
            title: "Choose profile photo",
            properties: ["openFile"],
            filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png"] }],
          });
          if (result.canceled) return snapshot();
          const file = result.filePaths[0];
          if ((await stat(file)).size > 10 * 1024 * 1024)
            throw Error("Choose a JPG or PNG under 10 MB.");
          const image = nativeImage.createFromPath(file);
          if (image.isEmpty()) throw Error("Could not read that image.");
          const { width, height } = image.getSize();
          const side = Math.min(width, height);
          const avatar = image.crop({
            x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2),
            width: side, height: side,
          }).resize({ width: 192, height: 192, quality: "best" });
          photo = "data:image/jpeg;base64," + avatar.toJPEG(86).toString("base64");
        }
        if (accounts.cloud !== cloud) throw Error("Account changed. Try again.");
        if (syncing) throw Error("Wait for cloud sync to finish, then try again.");
        beginSync();
        syncError = "";
        try {
          if (!win.isDestroyed()) win.webContents.send("update", snapshot());
          await saveProfilePhoto(store, cloud, photo);
          if (accounts.cloud === cloud)
            setAccounts({ ...accounts, cloud: { ...cloud, photo } });
          void refreshUsage();
        } finally {
          finishSync();
        }
        return snapshot();
      }
      case "sync":
        void refreshGoogle();
        await restoreCloud();
        await backupNow();
        return snapshot();
      case "stats": {
        const snap = cpus();
        let idle = 0,
          total = 0;
        for (const c of snap) {
          for (const v of Object.values(c.times)) total += v;
          idle += c.times.idle;
        }
        const prev = globalThis.__apCpu;
        globalThis.__apCpu = { idle, total };
        const cpu =
          prev && total > prev.total
            ? Math.round((1 - (idle - prev.idle) / (total - prev.total)) * 100)
            : 0;
        const memTotal = totalmem();
        const memUsed = memTotal - freemem();
        let diskUsed = 0,
          diskTotal = 0;
        try {
          const fs = statfsSync(folder);
          diskTotal = fs.blocks * fs.bsize;
          diskUsed = diskTotal - fs.bavail * fs.bsize;
        } catch {}
        return { cpu, memUsed, memTotal, diskUsed, diskTotal };
      }
      case "clipFullscreen":
        return;
      case "saveClip": {
        if (!j?.local) throw Error("Video unavailable.");
        requireClip(j);
        const name = j.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 80) || "AutoPush";
        const result = await dialog.showSaveDialog(win, {
          defaultPath: join(app.getPath("downloads"), name + ".mp4"),
          filters: [{ name: "MP4 video", extensions: ["mp4"] }],
        });
        if (!result.canceled && result.filePath) await copyFile(path(j), result.filePath);
        return;
      }
      case "sendClip": {
        if (!j?.local) throw Error("Video unavailable.");
        const link = v.link && j.video && ["public", "unlisted"].includes(j.visibility)
          ? encodeURIComponent("https://youtu.be/" + j.video) : "";
        const destinations = new Map([
          ["WhatsApp", "https://web.whatsapp.com/" + (link ? "send?text=" + link : "")],
          ["Telegram", link ? "https://t.me/share/url?url=" + link : "https://web.telegram.org/"],
          ["Instagram", "https://www.instagram.com/direct/inbox/"],
          ["Gmail", "https://mail.google.com/mail/?view=cm&fs=1&body=" + link],
        ]);
        const url = destinations.get(v.app);
        if (!url) throw Error("Unknown sharing destination.");
        await shell.openExternal(url);
        return;
      }
      case "show":
        if (j?.local) shell.showItemInFolder(path(j));
        return;
      case "watch":
        if (j?.video)
          await shell.openExternal(
            "https://www.youtube.com/watch?v=" + encodeURIComponent(j.video),
          );
        return;
      default:
        throw Error("Unknown action");
    }
    save(syncDelay);
    void run();
    return snapshot();
  });
  win.loadFile(join(import.meta.dirname, "../dist/index.html"));
  void refreshGoogle();
  // Actions wait for this promise, so it must never reject.
  const startup = finishStartup();
  async function finishStartup() {
    try {
      await restoreCloud();
      save();
    } catch (error) {
      syncError = error.message;
    }
    started = true;
    void run();
  }
}
app.on("window-all-closed", () => app.quit());
