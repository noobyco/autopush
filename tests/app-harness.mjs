import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";
import { profiles, storedProfiles } from "../desktop/accounts.mjs";
import { createBackup } from "../desktop/backup.mjs";
import { clipKey, remoteStore, vaultKey } from "../desktop/cloud.mjs";
import { packWithKey, unpackVault } from "../desktop/crypto.mjs";

// Runs the real desktop/main.mjs without Electron, against a local backend.
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "electron"
      ? {
          url: new URL("./electron-stub.mjs", import.meta.url).href,
          shortCircuit: true,
        }
      : next(specifier, context);
  },
});

export const password = "super-secret";
export const jobId = (letter) =>
  letter.repeat(8) + "-bbbb-4ccc-8ddd-eeeeeeeeeeee";

// Requests that leave this computer are recorded and answered here.
const outside = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (address, options = {}) => {
  const url = String(address);
  if (new URL(url).hostname === "127.0.0.1") {
    return realFetch(address, options);
  }
  const { method = "GET", headers = {}, body } = options;
  const text = body && (await new Response(body).text());
  outside.push({ method, url, key: headers.Authorization, body: text });
  if (url.endsWith("/generations")) {
    return Response.json({ request_id: "request" });
  }
  if (url.endsWith("/videos/request")) {
    return Response.json({
      status: "done",
      video: { url: "https://cdn.example/clip" },
    });
  }
  if (url.endsWith("/token")) {
    const refresh = new URLSearchParams(text).get("refresh_token");
    return Response.json({ access_token: "access-" + refresh });
  }
  if (url.includes("/upload/youtube/")) {
    const location = "https://www.googleapis.com/session";
    return new Response(null, { headers: { location } });
  }
  return url.endsWith("/session")
    ? Response.json({ id: "youtubeId" })
    : new Response("clip");
};

export async function startBackend(t) {
  const objects = new Map();
  const backend = { objects, log: [], refuse: () => undefined };
  const accounts = new Map();
  const signedIn = (email) => ({
    email,
    name: "Name",
    token: "token-" + email,
    vault: objects.get(vaultKey(email)).toString("base64"),
  });
  const routes = {
    async "POST /auth/register"(body) {
      const { email, name, password } = JSON.parse(body);
      if (accounts.has(email)) {
        return [409, { error: "Account exists." }];
      }
      await backend.addAccount(email, { name, password });
      return [200, signedIn(email)];
    },
    "POST /auth/login"(body) {
      const { email: typed, password } = JSON.parse(body);
      const email = typed.trim().toLowerCase();
      return accounts.get(email) === password
        ? [200, signedIn(email)]
        : [401, { error: "Invalid email or password." }];
    },
    "POST /auth/logout": () => [200, { ok: true }],
    "GET /storage/files"(_body, url) {
      const prefix = url.searchParams.get("prefix");
      const files = [...objects.keys()]
        .filter((customId) => customId.startsWith(prefix))
        .map((customId) => ({ customId, name: backend.names.get(customId) }));
      return [200, { files }];
    },
  };
  backend.names = new Map();
  const storage = {
    GET: (id) => (objects.has(id) ? [200, objects.get(id)] : [404, {}]),
    PUT(id, body, name) {
      objects.set(id, body);
      backend.names.set(id, name);
      return [200, {}];
    },
    DELETE(id) {
      objects.delete(id);
      return [200, { ok: true }];
    },
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const body = await buffer(req);
    const route = req.method + " " + url.pathname;
    backend.log.push({ route, authorization: req.headers.authorization });
    const [status, content] =
      (await backend.refuse(route)) ||
      (url.pathname.startsWith("/storage/object/")
        ? storage[req.method](
            url.pathname.split("/").pop(),
            body,
            req.headers["x-file-name"],
          )
        : ((await routes[route]?.(body, url)) ?? [404, { error: "None" }]));
    res.writeHead(status);
    res.end(Buffer.isBuffer(content) ? content : JSON.stringify(content));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  backend.url = "http://127.0.0.1:" + server.address().port;
  backend.addAccount = async (email, options = {}) => {
    const { name = "Name", library = {} } = options;
    const secret = options.password || password;
    accounts.set(email, secret);
    const session = await createBackup(
      remoteStore(backend.url),
      secret,
      email,
      name,
      profiles({}),
      { jobs: [] },
    );
    backend.editVault(email, library, secret);
    return { ...session, token: "token-" + email };
  };
  backend.vault = (email) =>
    unpackVault(objects.get(vaultKey(email)), password).data;
  backend.editVault = (email, changes, secret = password) => {
    const id = vaultKey(email);
    const { data, salt, key } = unpackVault(objects.get(id), secret);
    objects.set(id, packWithKey({ ...data, ...changes }, salt, key));
  };
  backend.storeClip = (email, id, bytes) =>
    storage.PUT(clipKey(email, id), Buffer.from(bytes), id + ".mp4");
  backend.hasClip = (email, id) => objects.has(clipKey(email, id));
  return backend;
}

let instance = 0;

// Starts the app on a new computer, or again on the folder of an earlier one.
export async function startApp(t, backend, options = {}) {
  const { accounts = {}, state, videos = [] } = options;
  let { folder } = options;
  if (!folder) {
    folder = mkdtempSync(join(tmpdir(), "ap-app-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    mkdirSync(join(folder, "clips"));
    writeFileSync(
      join(folder, "credentials"),
      JSON.stringify(storedProfiles(profiles(accounts))),
    );
  }
  const clip = (id) => join(folder, "clips", id + ".mp4");
  videos.forEach((id) => writeFileSync(clip(id), "video " + id));
  if (state) {
    writeFileSync(join(folder, "studio.json"), JSON.stringify(state));
  }
  outside.length = 0;
  process.env.AUTOPUSH_API_URL = backend.url;
  const frame = {};
  const host = { folder, frame, handlers: {} };
  host.onSend = (channel, data) => {
    if (channel === "update") {
      host.last = data;
    }
  };
  globalThis.host = host;
  await import("../desktop/main.mjs?instance=" + ++instance);
  const until = async (check, label) => {
    const end = Date.now() + 10000;
    while (!check(host.last)) {
      if (host.fatal || Date.now() > end) {
        throw Error(host.fatal || "Timed out waiting for " + label);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
  await until(() => host.handlers.studio, "the window");
  const call = (action, value) =>
    host.handlers.studio({ senderFrame: frame }, action, value);
  return {
    folder,
    outside,
    call,
    until,
    job: (id) => host.last.jobs.find((job) => job.id === id),
    hasVideo: (id) => existsSync(clip(id)),
    stored: () => JSON.parse(readFileSync(join(folder, "studio.json"), "utf8")),
    credentials: () =>
      JSON.parse(readFileSync(join(folder, "credentials"), "utf8")),
    // Restores and then backs up, and only returns once both are done.
    sync: () => call("sync"),
  };
}
