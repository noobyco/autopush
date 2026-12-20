import {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog,
  protocol,
  net,
  safeStorage,
  session,
} from "electron";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { generate, connect, upload, verifyKey } from "./providers.mjs";
import { desktopClient } from "./google.mjs";
import { apiUrl, createApiClient, validateApiUrl } from "./api.mjs";
import { uploadthingToken } from "./token.mjs";
import { clipKey, createStore, remoteStore, vaultKey } from "./cloud.mjs";
import {
  createBackup,
  pullBackup,
  pullSession,
  pushBackup,
  sessionRecord,
} from "./backup.mjs";
import { unpackVault } from "./crypto.mjs";
import { completeReset, requestReset } from "./recovery.mjs";
import { mailConfig, sendMail, welcomeMessage } from "./mail.mjs";
import { createJobs, publishing } from "./jobs.mjs";

import {
  profiles,
  prune,
  expiration,
  storedProfiles,
  summary,
  add,
  change,
  grokProfile,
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
  let accounts = profiles(saved, process.env.XAI_API_KEY);
  function setAccounts(next) {
    if (secure)
      write(
        vault,
        safeStorage.encryptString(JSON.stringify(storedProfiles(next))),
      );
    accounts = next;
  }
  const SAFE_JOB_ID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const validJobId = (id) => typeof id === "string" && SAFE_JOB_ID.test(id);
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
  let syncTimer;
  function expire() {
    const next = prune(accounts);
    if (next === accounts) return false;
    setAccounts(next);
    return true;
  }
  expire();
  const currentChannel = () =>
    accounts.youtube.find((p) => p.id === accounts.youtubeId);
  const state = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : { jobs: [], paused: false };
  if (!Array.isArray(state.chats)) state.chats = [];
  if (!Array.isArray(state.saved)) state.saved = [];
  if (!state.activeChat) state.activeChat = "legacy";
  state.jobs = Array.isArray(state.jobs)
    ? state.jobs.filter((j) => validJobId(j?.id))
    : [];
  const jobs = state.jobs;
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
      setAccounts(profiles(storedProfiles(next), process.env.XAI_API_KEY));
      syncError = "Your session expired or was revoked. Please sign in again.";
      return true;
    }
    return false;
  }
  const snapshot = () => ({
    secure,
    googleReady: !!(googleClient || remoteGoogle?.ready),
    cloudReady: store.ready,
    mailReady: api.ready || mailConfig().ready,
    syncing,
    syncError,
    chats: state.chats,
    saved: state.saved,
    activeChat: state.activeChat,
    ...summary(accounts),
    paused: state.paused,
    jobs: jobs.map(({ session, request, ...j }) => ({
      ...j,
      resuming: !!request,
      uploadStarted: !!session,
    })),
  });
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
  protocol.handle("clip", (req) => {
    const job = jobs.find(
      (j) =>
        validJobId(j.id) && j.id === new URL(req.url).hostname && j.local,
    );
    return job
      ? net.fetch(pathToFileURL(path(job)).href, { headers: req.headers })
      : new Response(null, { status: 404 });
  });
  function applyRestored(restored) {
    setAccounts(restored.accounts);
    state.chats = restored.chats;
    state.saved = restored.saved;
    state.activeChat = restored.activeChat;
    jobs.splice(
      0,
      jobs.length,
      ...(restored.jobs || []).filter((j) => validJobId(j?.id)),
    );
  }
  async function restoreCloud() {
    if (!store.ready || !accounts.cloud) return;
    try {
      const restored = await pullSession(
        store,
        accounts,
        state,
        path,
        (job, bytes) => write(path(job), bytes),
      );
      if (restored) applyRestored(restored);
    } catch (error) {
      if (!handleAuthError(error)) syncError = error.message;
    }
  }
  function wipeLocalLibrary() {
    for (const name of readdirSync(folder))
      rmSync(join(folder, name), { force: true });
    jobs.splice(0, jobs.length);
    state.chats = [];
    state.saved = [];
    state.activeChat = "legacy";
  }
  function queueBackup() {
    if (!store.ready || !accounts.cloud) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      void backupNow();
    }, 1200);
  }
  async function backupNow() {
    if (!store.ready || !accounts.cloud || syncing) return;
    syncing = true;
    syncError = "";
    if (!win.isDestroyed()) win.webContents.send("update", snapshot());
    try {
      await pushBackup(store, accounts, state, path);
    } catch (error) {
      if (!handleAuthError(error)) syncError = error.message;
    } finally {
      syncing = false;
      if (!win.isDestroyed()) win.webContents.send("update", snapshot());
    }
  }
  function save() {
    write(file, JSON.stringify(state));
    if (!win.isDestroyed()) win.webContents.send("update", snapshot());
    queueBackup();
  }
  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    try {
      while (!state.paused) {
        const j = jobs.findLast((j) => j.state === "Queued");
        if (!j) break;
        try {
          expire();
          let grok;
          try {
            ({ grok } = jobAccounts(accounts, j));
          } catch (error) {
            state.paused = true;
            j.error = error.message;
            save();
            break;
          }
          delete j.error;
          if (!j.local) {
            j.state = "Generating";
            save();
            await generate(j, grok.key, save, path(j));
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
    if (!j.local && !j.grokId && (saved.key || accounts.grok.length === 1)) {
      j.grokId = accounts.grok[0].id;
      j.grokName = accounts.grok[0].name;
    }
    if (["Generating", "Uploading"].includes(j.state)) {
      if (j.state === "Generating" && !j.request) {
        j.state = "Failed";
        j.error =
          "Interrupted before confirmation. Check xAI usage before generating again.";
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
  ipcMain.handle("studio", async (event, action, v) => {
    if (event.senderFrame !== win.webContents.mainFrame)
      throw Error("Invalid frame");
    if (expire()) save();
    if (["key", "connect"].includes(action) && !secure)
      throw Error(
        "Unlock the system keyring and restart AutoPush to save accounts.",
      );
    const j = jobs.find((j) => j.id === v?.id);
    switch (action) {
      case "load":
        return snapshot();
      case "key": {
        const key = v.key.trim();
        const name = await verifyKey(key);
        setAccounts(
          add(accounts, "grok", {
            ...grokProfile(key, v.name.trim() || name),
            expiresAt: expiration(v.term),
          }),
        );
        break;
      }
      case "switch":
      case "disconnect":
        setAccounts(change(accounts, v, action === "disconnect", jobs));
        break;
      case "connect": {
        if (connecting) throw Error("Sign-in already pending.");
        connecting = true;
        try {
          expiration(v.term);
          if (api.ready) {
            if (!accounts.cloud?.token)
              throw Error("Sign in to your AutoPush account before connecting YouTube.");
            remoteGoogle = await api.googleConfig();
            if (!remoteGoogle?.ready || !remoteGoogle?.clientId)
              throw Error("YouTube sign-in is unavailable on the server.");
            googleClient = { client_id: remoteGoogle.clientId, remote: true };
          }
          if (!googleClient)
            throw Error("YouTube sign-in is unavailable in this build.");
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
      case "enqueue":
        if (!v.grokId || v.grokId !== accounts.grokId)
          throw Error("Select a Grok account and confirm again.");
        {
          const batch = createJobs(v, currentChannel());
          const grok = accounts.grok.find((p) => p.id === v.grokId);
          for (const job of batch) {
            if (typeof v.chatId === "string" && v.chatId.length <= 64)
              job.chatId = v.chatId;
            job.grokId = grok.id;
            job.grokName = grok.name;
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
          !j ||
          !["Ready", "Cancelled", "Failed", "Uploaded"].includes(j.state)
        )
          throw Error("Job in progress.");
        rmSync(path(j) + ".image", { force: true });
        rmSync(path(j), { force: true });
        rmSync(path(j) + ".part", { force: true });
        if (store.ready && accounts.cloud)
          await store
            .remove(clipKey(accounts.cloud.email, j.id))
            .catch(() => {});
        jobs.splice(jobs.indexOf(j), 1);
        break;
      case "workspace": {
        if (
          Array.isArray(v?.chats) &&
          (v.chats.length || !state.chats.length || !accounts.cloud)
        )
          state.chats = v.chats.slice(0, 200);
        if (
          Array.isArray(v?.saved) &&
          (v.saved.length || !state.saved.length || !accounts.cloud)
        )
          state.saved = v.saved
            .filter((p) => typeof p === "string")
            .slice(0, 100);
        if (typeof v?.activeChat === "string" && v.activeChat.length <= 64)
          state.activeChat = v.activeChat;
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
        if (
          jobs.some((job) =>
            ["Queued", "Generating", "Uploading"].includes(job.state),
          )
        )
          throw Error("Finish or pause in-progress jobs before signing in.");
        if (api.ready) {
          if (action === "register") {
            const auth = await api.register({
              email: v.email,
              name: v.name,
              password: v.password,
            });
            const tempStore = remoteStore(api.baseUrl, () => auth.token);
            const blob = await tempStore.get(vaultKey(auth.email));
            const { salt, key } = unpackVault(blob, v.password);
            setAccounts({
              ...accounts,
              cloud: sessionRecord(auth.email, auth.name, salt, key, auth.token),
            });
          } else {
            const auth = await api.login({
              email: v.email,
              password: v.password,
            });
            const tempStore = remoteStore(api.baseUrl, () => auth.token);
            applyRestored(
              await pullBackup(
                tempStore,
                v.password,
                auth.email,
                auth.name,
                accounts,
                state,
                path,
                (job, bytes) => write(path(job), bytes),
                auth.token,
              ),
            );
          }
        } else if (action === "register") {
          const cloud = await createBackup(
            store,
            v.password,
            v.email,
            v.name,
            accounts,
            state,
          );
          setAccounts({ ...accounts, cloud });
          try {
            await sendMail({
              to: cloud.email,
              ...welcomeMessage(cloud.email, cloud.name),
            });
          } catch (error) {
            syncError = error.message;
          }
        } else {
          applyRestored(
            await pullBackup(
              store,
              v.password,
              v.email,
              v.name,
              accounts,
              state,
              path,
              (job, bytes) => write(path(job), bytes),
            ),
          );
        }
        break;
      }
      case "logout":
        wipeLocalLibrary();
        setAccounts(profiles({}, process.env.XAI_API_KEY));
        syncError = "";
        break;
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
      case "sync":
        if (api.ready) {
    remoteGoogle = await api.googleConfig().catch(() => null);
    if (remoteGoogle?.ready && remoteGoogle?.clientId)
      googleClient = { client_id: remoteGoogle.clientId, remote: true };
  }
  await restoreCloud();
        await backupNow();
        return snapshot();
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
    save();
    void run();
    return snapshot();
  });
  if (api.ready) {
    remoteGoogle = await api.googleConfig().catch(() => null);
    if (remoteGoogle?.ready && remoteGoogle?.clientId)
      googleClient = { client_id: remoteGoogle.clientId, remote: true };
  }
  await restoreCloud();
  win.loadFile(join(import.meta.dirname, "../dist/index.html"));
  save();
  void run();
}
app.on("window-all-closed", () => app.quit());
