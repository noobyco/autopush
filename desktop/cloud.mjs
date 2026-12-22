import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export function ownerId(email) {
  return createHash("sha256").update(email).digest("hex").slice(0, 32);
}

export function vaultKey(email) {
  return "ap-vault-" + ownerId(email);
}

export function wrapFile(email) {
  return "ap-wrap-" + ownerId(email);
}

export function resetFile(email) {
  return "ap-reset-" + ownerId(email);
}

export function wrapKeyFor(token, dir) {
  const secret = decodeToken(token).apiKey || "directory:" + (dir || "local");
  return createHash("sha256")
    .update("autopush-wrap:" + secret)
    .digest();
}

export function clipKey(email, jobId) {
  return (
    "ap-clip-" + ownerId(email) + "-" + jobId.replaceAll("-", "").slice(0, 24)
  );
}

export function clipPrefix(email) {
  return "ap-clip-" + ownerId(email) + "-";
}

export function uploadName(id, name) {
  const vault = /^ap-vault-([a-f0-9]{32})/.exec(id);
  if (vault) return "autopush/" + vault[1] + "/vault.bin";
  const wrap = /^ap-wrap-([a-f0-9]{32})/.exec(id);
  if (wrap) return "autopush/" + wrap[1] + "/wrap.bin";
  const reset = /^ap-reset-([a-f0-9]{32})/.exec(id);
  if (reset) return "autopush/" + reset[1] + "/reset.json";
  const clip = /^ap-clip-([a-f0-9]{32})-/.exec(id);
  if (clip) {
    const file =
      name && String(name).includes(".mp4") ? String(name) : "clip.mp4";
    return "autopush/" + clip[1] + "/clips/" + file.split("/").pop();
  }
  return name || id;
}

export function jobIdFromClip(file) {
  const text = `${file?.name || ""} ${file?.customId || ""}`;
  const match = text.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  );
  return match ? match[0].toLowerCase() : null;
}

export function directoryStore(root) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const path = (id) => join(root, id.replaceAll("/", "_"));
  return {
    ready: true,
    kind: "directory",
    wrapKey: wrapKeyFor(undefined, root),
    async put(id, bytes, name) {
      const tmp = path(id) + ".tmp";
      writeFileSync(tmp, bytes, { mode: 0o600 });
      renameSync(tmp, path(id));
      if (name) writeFileSync(path(id) + ".name", name, { mode: 0o600 });
    },
    async get(id) {
      return existsSync(path(id)) ? readFileSync(path(id)) : null;
    },
    async files(prefix) {
      return readdirSync(root)
        .filter((name) => !name.endsWith(".tmp") && !name.endsWith(".name"))
        .filter((name) => name === prefix || name.startsWith(prefix))
        .map((id) => ({
          customId: id,
          name: existsSync(path(id) + ".name")
            ? readFileSync(path(id) + ".name", "utf8")
            : id,
        }));
    },
    async remove(id) {
      rmSync(path(id), { force: true });
      rmSync(path(id) + ".name", { force: true });
    },
  };
}

function decodeToken(token) {
  const value = String(token || "").trim();
  if (!value) return {};
  if (value.startsWith("sk_")) return { apiKey: value };
  try {
    return JSON.parse(Buffer.from(value, "base64").toString("utf8"));
  } catch {
    return { apiKey: value };
  }
}

export function uploadthingStore(token) {
  const { apiKey, appId } = decodeToken(token);
  if (!apiKey) return { ready: false, kind: "uploadthing" };
  const headers = {
    "content-type": "application/json",
    "x-uploadthing-api-key": apiKey,
  };
  async function request(path, body) {
    const res = await fetch("https://api.uploadthing.com" + path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: text };
    }
    if (!res.ok)
      throw Error(json.error || json.message || "UploadThing request failed.");
    return json;
  }
  async function list() {
    const listed = await request("/v6/listFiles", { limit: 500, offset: 0 });
    return listed.files || listed.data || [];
  }
  function sameBackup(file, id) {
    const customId = file.customId || "";
    return customId === id || customId.startsWith(id + "-");
  }
  async function find(id) {
    return (await list())
      .filter((f) => sameBackup(f, id) && f.status === "Uploaded")
      .sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0))[0];
  }
  function uploadFile(bytes, name, type) {
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    return new File([copy], name, { type });
  }
  return {
    ready: true,
    kind: "uploadthing",
    wrapKey: wrapKeyFor(token),
    async put(id, bytes, name, type) {
      const kind = type || "application/octet-stream";
      const filename = uploadName(id, name);
      const previous = (await list())
        .filter((f) => sameBackup(f, id))
        .map((f) => f.key)
        .filter(Boolean);
      const customId = id + "-" + randomBytes(6).toString("hex");
      const slot = await request("/v7/prepareUpload", {
        fileName: filename,
        fileSize: bytes.length,
        fileType: kind,
        acl: "public-read",
        customId,
      });
      if (!slot.url) throw Error("UploadThing did not return an upload URL.");
      const body = new FormData();
      body.append("file", uploadFile(bytes, filename, kind));
      const sent = await fetch(slot.url, { method: "PUT", body });
      if (!sent.ok) {
        const detail = (await sent.text()).trim().slice(0, 180);
        throw Error(
          "Could not upload to UploadThing storage." +
            (detail ? " " + detail : ""),
        );
      }
      const stale = previous.filter((key) => key !== slot.key);
      if (stale.length)
        await request("/v6/deleteFiles", { fileKeys: stale }).catch(() => {});
    },
    async get(id) {
      const file = await find(id);
      if (!file) return null;
      let url = file.ufsUrl || file.url;
      if (!url) {
        try {
          const access = await request("/v6/requestFileAccess", {
            fileKey: file.key,
            expiresIn: 3600,
          });
          url = access.ufsUrl || access.url;
        } catch {
          url = appId
            ? "https://" + appId + ".ufs.sh/f/" + file.key
            : "https://utfs.io/f/" + file.key;
        }
      }
      const res = await fetch(url);
      if (!res.ok) throw Error("Could not download AutoPush backup.");
      return Buffer.from(await res.arrayBuffer());
    },
    async files(prefix) {
      return (await list())
        .filter(
          (f) =>
            f.status === "Uploaded" &&
            f.customId &&
            (f.customId === prefix || f.customId.startsWith(prefix)),
        )
        .map((f) => ({
          customId: f.customId,
          name: f.name,
          uploadedAt: f.uploadedAt,
        }));
    },
    async remove(id) {
      const keys = (await list())
        .filter((f) => sameBackup(f, id) && f.key)
        .map((f) => f.key);
      if (keys.length) {
        await request("/v6/deleteFiles", { fileKeys: keys });
      }
    },
  };
}

function usageFrom(json) {
  const { used, limit } = json || {};
  return Number.isFinite(used) && Number.isFinite(limit)
    ? { used, limit }
    : null;
}

export function remoteStore(baseUrl, getToken = () => "") {
  const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return { ready: false, kind: "remote" };
  function request(path, options) {
    return fetch(clean + path, { ...options, redirect: "error" });
  }
  function authHeaders(extra = {}) {
    const token = getToken?.() || "";
    return {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }
  async function responseError(res, message) {
    const json = await res.json().catch(() => ({}));
    const err = Error(json.error || `${message} (${res.status}).`);
    err.status = res.status;
    err.code = json.code;
    err.usage = usageFrom(json);
    return err;
  }
  return {
    ready: true,
    kind: "remote",
    async put(id, bytes, name, type) {
      const res = await request(
        `/storage/object/${encodeURIComponent(id)}`,
        {
          method: "PUT",
          headers: authHeaders({
            "content-type": type || "application/octet-stream",
            ...(name ? { "x-file-name": name } : {}),
          }),
          body: bytes,
          signal: AbortSignal.timeout(180000),
        },
      );
      if (!res.ok) {
        throw await responseError(res, "Could not upload backup");
      }
      const json = await res.json().catch(() => ({}));
      return usageFrom(json.usage);
    },
    async get(id) {
      const res = await request(
        `/storage/object/${encodeURIComponent(id)}`,
        {
          method: "GET",
          headers: authHeaders(),
          signal: AbortSignal.timeout(180000),
        },
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        throw await responseError(res, "Could not download backup");
      }
      return Buffer.from(await res.arrayBuffer());
    },
    async files(prefix) {
      const res = await request(
        `/storage/files?prefix=${encodeURIComponent(prefix)}`,
        {
          method: "GET",
          headers: authHeaders(),
          signal: AbortSignal.timeout(60000),
        },
      );
      if (!res.ok) {
        throw await responseError(res, "Could not list backups");
      }
      const json = await res.json();
      return json.files || [];
    },
    // Null if the backend does not report usage.
    async usage() {
      const res = await request("/storage/usage", {
        method: "GET",
        headers: authHeaders(),
        signal: AbortSignal.timeout(60000),
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        throw await responseError(res, "Could not read storage usage");
      }
      return usageFrom(await res.json());
    },
    async remove(id) {
      const res = await request(`/storage/object/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok && res.status !== 404) {
        throw await responseError(res, "Could not delete backup");
      }
    },
  };
}

export function createStore({ dir, token, apiUrl, getToken } = {}) {
  if (apiUrl) return remoteStore(apiUrl, getToken);
  if (dir) return directoryStore(dir);
  const remote = uploadthingStore(token);
  return remote.ready
    ? remote
    : {
        ready: false,
        kind: "none",
        wrapKey: wrapKeyFor(token, dir),
        async files() {
          return [];
        },
      };
}

export function jobPayload(jobs) {
  return jobs.map(({ session, request, ...job }) => ({
    ...job,
    local: !!job.local,
  }));
}

export function mergeJobs(current, incoming) {
  const map = new Map(current.map((j) => [j.id, j]));
  for (const job of incoming) {
    const previous = map.get(job.id);
    if (!previous || job.created >= previous.created) map.set(job.id, job);
  }
  return [...map.values()].sort((a, b) => b.created - a.created);
}
