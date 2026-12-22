import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { downloadVideo } from "./video-download.mjs";

const google = "https://www.googleapis.com";
const grok = "https://api.grok.com/v1/videos";
const synthesia = "https://api.synthesia.io/v2/videos";
const ltx = "https://api.ltx.io/v2/text-to-video";
export const MODEL_PROVIDERS = {
  "grok-imagine-video": "grok",
  "grok-imagine-video-1.5": "grok",
  "grok-imagine-video-1.5-lite": "grok",
  "synthesia-video": "synthesia",
  "ltx-video": "ltx",
};
const auth = (key) => ({ Authorization: "Bearer " + key });
async function request(url, options = {}) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(60000),
    ...options,
  });
  if (!r.ok) {
    const data = await r.json().catch(() => ({}));
    throw new Error(
      String(
        data.error_description ||
          data.error?.message ||
          data.message ||
          data.error ||
          "Provider error",
      ).slice(0, 350) +
        " (" +
        r.status +
        ")",
    );
  }
  return r;
}
// A redirect could carry the API key or the prompt to another host.
function providerRequest(url, options) {
  return request(url, { ...options, redirect: "error" });
}
function post(data, key) {
  return {
    method: "POST",
    headers: { ...auth(key), "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}
export async function generate(job, key, save, path, sourcePath) {
  // The key follows the provider and the endpoint follows the model.
  if (MODEL_PROVIDERS[job.model] !== (job.provider || "grok")) {
    throw Error("This model does not belong to the selected provider.");
  }
  if (!key) throw Error("Connect the selected provider in Accounts.");
  if (job.model === "synthesia-video") return generateSynthesia(job, key, save, path);
  if (job.model === "ltx-video") return generateLtx(job, key, save, path);
  if (!job.request) {
    const { prompt, model, duration, aspect_ratio, resolution } = job;
    const input = job.image
      ? {
          image: {
            url:
              "data:" +
              job.image +
              ";base64," +
              (await readFile(path + ".image", "base64")),
          },
        }
      : { aspect_ratio };
    const result = await (
      await providerRequest(
        grok + (job.sourceId ? "/edits" : "/generations"),
        job.sourceId
          ? post(
              {
                prompt,
                model,
                video: {
                  url:
                    "data:video/mp4;base64," +
                    (await readFile(sourcePath, "base64")),
                },
              },
              key,
            )
          : post({ prompt, model, duration, ...input, resolution }, key),
      )
    ).json();
    if (!result.request_id) throw Error("Missing Grok request ID.");
    job.request = result.request_id;
    save();
  }
  for (let i = 0; i < 360; i++) {
    const result = await (
      await providerRequest(grok + "/" + encodeURIComponent(job.request), {
        headers: auth(key),
      })
    ).json();
    if (result.status === "done") {
      if (result.video.respect_moderation === false)
        throw Error("Video unavailable.");
      return downloadVideo(result.video.url, path);
    }
    if (
      !["pending", "processing", "queued", "in_progress"].includes(
        result.status,
      )
    )
      throw Error(
        "Grok job " +
          result.status +
          ". Reuse prompt to start a new generation.",
      );
    await delay(5000);
  }
  throw Error("Still waiting for Grok. Resume to check again.");
}

async function generateSynthesia(job, key, save, path) {
  if (!job.request) {
    const created = await (await providerRequest(synthesia, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: job.title,
        aspectRatio: job.aspect_ratio === "9:16" ? "9:16" : "16:9",
        input: [{ scriptText: job.prompt, avatar: "anna_costume1_cameraA", background: "off_white" }],
      }),
    })).json();
    if (!created.id) throw Error("Synthesia did not return a video ID.");
    job.request = created.id;
    save();
  }
  for (let i = 0; i < 360; i++) {
    const result = await (await providerRequest(synthesia + "/" + encodeURIComponent(job.request), { headers: { Authorization: key } })).json();
    if (result.status === "complete") {
      if (!result.download) throw Error("Synthesia completed without a download URL.");
      return downloadVideo(result.download, path);
    }
    if (!["in_progress", "queued", "pending"].includes(result.status)) throw Error("Synthesia job " + result.status + ".");
    await delay(5000);
  }
  throw Error("Still waiting for Synthesia. Resume to check again.");
}

async function generateLtx(job, key, save, path) {
  if (!job.request) {
    const created = await (await providerRequest(ltx, {
      ...post({ prompt: job.prompt, model: job.ltxModel || "ltx-2-5-fast", duration: job.duration, resolution: job.resolution === "1080p" ? "1920x1080" : job.resolution === "480p" ? "854x480" : "1280x720" }, key),
    })).json();
    if (!created.id) throw Error("LTX did not return a job ID.");
    job.request = created.id;
    save();
  }
  for (let i = 0; i < 360; i++) {
    const result = await (await providerRequest(ltx + "/" + encodeURIComponent(job.request), { headers: auth(key) })).json();
    if (["completed", "complete", "succeeded"].includes(result.status)) {
      const url = result.video_url || result.video?.url || result.output?.url;
      if (!url) throw Error("LTX completed without a video URL.");
      return downloadVideo(url, path);
    }
    if (!["pending", "processing", "queued", "in_progress"].includes(result.status)) throw Error("LTX job " + result.status + ".");
    await delay(5000);
  }
  throw Error("Still waiting for LTX. Resume to check again.");
}

async function token(client, fields) {
  const r = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ ...client, ...fields }),
  });
  return r.json();
}
export async function connect(client, open, api) {
  const random = () => randomBytes(32).toString("base64url");
  const state = random(),
    verifier = random();
  let redirect_uri, reply;
  function complete(success) {
    if (!reply || reply.writableEnded) return;
    const title = success ? "YouTube connected" : "Sign-in didn’t finish";
    reply.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'",
    });
    reply.end(
      `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>AutoPush · ${title}</title><style>body{background:#101014;color:#f6f5fb;font:1rem system-ui;margin:0;display:grid;place-items:center;min-height:100svh}main{padding:24px;max-width:32rem}strong{color:#b69aff}p{color:#c7c6d2;line-height:1.6}h1{font-size:clamp(1.6rem,5vw,2.2rem);letter-spacing:-.04em}</style><main><strong>AutoPush</strong><h1>${title}</h1><p>${success ? "You can close this tab and return to AutoPush." : "Return to AutoPush to try again."}</p></main></html>`,
    );
  }
  try {
    const code = await new Promise((resolve, reject) => {
      const server = createServer((req, res) => {
        const u = URL.parse(req.url, "http://127.0.0.1");
        if (!u || reply || u.searchParams.get("state") !== state) {
          res.writeHead(400).end();
          return;
        }
        reply = res;
        finish(u.searchParams.get("code"));
      });
      const timer = setTimeout(() => finish(), 180000);
      function finish(code) {
        clearTimeout(timer);
        server.close();
        if (code) resolve(code);
        else reject(Error("Google sign-in cancelled or expired."));
      }
      server.on("error", () => finish());
      server.listen(0, "127.0.0.1", () => {
        redirect_uri = "http://127.0.0.1:" + server.address().port + "/";
        const params = new URLSearchParams({
          client_id: client.client_id,
          redirect_uri,
          response_type: "code",
          scope:
            google +
            "/auth/youtube.upload " +
            google +
            "/auth/youtube.readonly",
          access_type: "offline",
          prompt: "consent select_account",
          state,
          code_challenge_method: "S256",
          code_challenge: createHash("sha256")
            .update(verifier)
            .digest("base64url"),
        });
        open("https://accounts.google.com/o/oauth2/v2/auth?" + params).catch(
          () => finish(),
        );
      });
    });
    const t = client.remote
      ? await api.googleExchange({
          code,
          redirectUri: redirect_uri,
          codeVerifier: verifier,
        })
      : await token(client, {
          code,
          redirect_uri,
          grant_type: "authorization_code",
          code_verifier: verifier,
        });
    const { items } = await (
      await request(google + "/youtube/v3/channels?mine=true&part=snippet", {
        headers: auth(t.access_token),
      })
    ).json();
    if (!items?.length || !t.refresh_token)
      throw Error("Select a YouTube channel and grant both permissions.");
    complete(true);
    return {
      name: items[0].snippet.title,
      id: items[0].id,
      refresh: t.refresh_token,
      client: client.remote
        ? { client_id: client.client_id, remote: true }
        : client,
    };
  } finally {
    complete(false);
  }
}
// Ends the whole permission at Google, on every computer that uses it.
export async function revokeGoogle(refreshToken) {
  await request("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    body: new URLSearchParams({ token: refreshToken }),
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
}
export function metadata(job) {
  const { title, description, kids, visibility, when } = job;
  const status = {
    privacyStatus: visibility,
    selfDeclaredMadeForKids: kids,
    containsSyntheticMedia: true,
  };
  if (visibility === "scheduled") {
    if (!(Date.parse(when) > Date.now()))
      throw Error("Publish time has passed. Choose a later time.");
    status.privacyStatus = "private";
    status.publishAt = new Date(when).toISOString();
  }
  return { snippet: { title, description, categoryId: "22" }, status };
}
export async function upload(job, account, path, save, api) {
  if (!account || account.id !== job.channel)
    throw Error("Reconnect the original channel.");
  const { access_token } = account.client?.remote
    ? await api.googleRefresh({ refreshToken: account.refresh })
    : await token(account.client, {
        refresh_token: account.refresh,
        grant_type: "refresh_token",
      });
  const headers = auth(access_token);
  const { size } = await stat(path);
  let start = 0;
  if (!job.session) {
    const options = post(metadata(job), access_token);
    Object.assign(options.headers, {
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(size),
    });
    const r = await request(
      google +
        "/upload/youtube/v3/videos?part=snippet,status&uploadType=resumable&notifySubscribers=false",
      options,
    );
    const url = new URL(r.headers.get("location"));
    if (url.origin !== google) throw Error("Invalid upload session.");
    job.session = url.href;
    save();
  } else {
    if (new URL(job.session).origin !== google) throw Error("Invalid session.");
    const r = await fetch(job.session, {
      method: "PUT",
      headers: { ...headers, "Content-Range": "bytes */" + size },
      signal: AbortSignal.timeout(30000),
    });
    if (r.ok) return (await r.json()).id;
    if (r.status !== 308)
      throw Error(
        "Cannot resume. Check YouTube Studio before uploading again.",
      );
    const range = r.headers.get("range");
    if (range) start = Number(range.split("-")[1]) + 1;
  }
  const r = await request(job.session, {
    method: "PUT",
    headers: {
      ...headers,
      "Content-Length": String(size - start),
      "Content-Range": "bytes " + start + "-" + (size - 1) + "/" + size,
      "Content-Type": "video/mp4",
    },
    body: createReadStream(path, { start }),
    duplex: "half",
    signal: AbortSignal.timeout(600000),
  });
  return (await r.json()).id;
}

export async function verifyKey(key) {
  return (await inspectGrok(key)).name;
}

async function fetchJsonSafe(url, headers, timeoutMs = 15000) {
  try {
    const r = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });
    if (!r.ok) return { ok: false, status: r.status, data: null };
    return { ok: true, status: r.status, data: await r.json().catch(() => null) };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function formatText(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const items = value
      .map((item) => (typeof item === "string" ? item : item?.id || item?.name || ""))
      .filter(Boolean);
    return items.length ? items.slice(0, 8).join(", ") : null;
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const text = String(value).trim();
  return text || null;
}

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? formatText(value) : date.toLocaleDateString();
}

function formatCredits(obj) {
  if (!obj || typeof obj !== "object") return null;
  for (const key of [
    "remaining_credits",
    "remainingCredits",
    "credits_remaining",
    "creditsRemaining",
    "credits",
    "balance",
    "available_credits",
  ]) {
    const v = obj[key];
    if (v !== undefined && v !== null) {
      if (typeof v === "object") {
        const inner = v.remaining ?? v.available ?? v.amount ?? v.balance;
        if (inner !== undefined && inner !== null) return String(inner);
      } else {
        return String(v);
      }
    }
  }
  return null;
}

async function inspectGrok(key) {
  if (!key || /\s/.test(key)) throw Error("Enter a valid xAI API key.");
  let response;
  try {
    response = await fetch("https://api.grok.com/v1/api-key", {
      headers: auth(key),
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
  } catch {
    throw Error("Cannot reach Grok. Check your connection and try again.");
  }
  if (!response.ok)
    throw Error(
      [401, 403].includes(response.status)
        ? "Grok rejected this key. Check the key and its permissions."
        : "Grok verification failed (" +
            response.status +
            "). Try again later.",
    );
  const info = await response.json();
  if (info.api_key_blocked || info.api_key_disabled || info.team_blocked)
    throw Error("This key or its team is disabled or blocked.");
  const name = info.name || "Grok";
  return {
    name,
    details: {
      name: formatText(info.name),
      keyId: formatText(info.redacted_api_key || info.api_key_id || info.id),
      status: formatText(info.status) || "Active",
      plan: formatText(info.plan || info.tier || info.subscription_tier),
      credits: formatCredits(info),
      workspace: formatText(info.team_id || info.organization_id || info.user_id),
      created: formatDate(info.create_time || info.created_at),
      scopes: formatText(info.acls || info.permissions || info.scopes),
      models: formatText(info.models),
      videos: null,
    },
  };
}

async function inspectSynthesia(key) {
  if (!key || /\s/.test(key)) throw Error("Enter a valid Synthesia API key.");
  const headers = { Authorization: key };
  const [videosRes, billingRes] = await Promise.all([
    fetchJsonSafe(synthesia + "?limit=1", headers),
    fetchJsonSafe("https://api.synthesia.io/v2/billing", headers),
  ]);
  if (!videosRes.ok) {
    if (videosRes.status === 0)
      throw Error("Cannot reach Synthesia. Check your connection and try again.");
    throw Error(
      [401, 403].includes(videosRes.status)
        ? "Synthesia rejected this key. Check the key and its permissions."
        : "Synthesia verification failed (" + videosRes.status + "). Try again later.",
    );
  }
  const vData = videosRes.data || {};
  const bData = billingRes.ok ? billingRes.data || {} : {};
  const totalVideos =
    typeof vData.total === "number"
      ? String(vData.total)
      : Array.isArray(vData.videos)
        ? String(vData.videos.length)
        : null;
  const workspace = formatText(
    bData.workspace_name || bData.workspace?.name || bData.account_name || vData.workspace_name,
  );
  const name = workspace || "Synthesia";
  return {
    name,
    details: {
      name: workspace || "Synthesia",
      keyId: formatText(bData.api_key_id || bData.account_id || bData.id),
      status: formatText(bData.status) || "Active",
      plan: formatText(bData.plan || bData.plan_name || bData.tier || bData.subscription?.plan),
      credits: formatCredits(bData),
      workspace: formatText(bData.workspace_id || bData.workspace?.id || workspace),
      created: formatDate(bData.billing_period_start || bData.created_at),
      scopes: formatText(bData.scopes || bData.permissions),
      models: null,
      videos: totalVideos,
    },
  };
}

async function inspectLtx(key) {
  if (!key || /\s/.test(key)) throw Error("Enter a valid LTX API key.");
  const headers = auth(key);
  const [accountRes, modelsRes] = await Promise.all([
    fetchJsonSafe("https://api.ltx.io/v2/account", headers),
    fetchJsonSafe("https://api.ltx.io/v2/models", headers),
  ]);
  const statuses = [accountRes.status, modelsRes.status];
  if (statuses.every((s) => s === 0))
    throw Error("Cannot reach LTX. Check your connection and try again.");
  if (statuses.some((s) => s === 401 || s === 403) && !accountRes.ok && !modelsRes.ok)
    throw Error("LTX rejected this key. Check the key and its permissions.");
  const aData = accountRes.ok ? accountRes.data || {} : {};
  const mData = modelsRes.ok ? modelsRes.data || {} : {};
  const modelList = Array.isArray(mData)
    ? mData
    : Array.isArray(mData.models)
      ? mData.models
      : Array.isArray(mData.data)
        ? mData.data
        : null;
  const name = formatText(aData.name || aData.email || aData.account_name) || "LTX";
  return {
    name,
    details: {
      name,
      keyId: formatText(aData.id || aData.account_id || aData.key_id),
      status: formatText(aData.status) || "Active",
      plan: formatText(aData.plan || aData.tier || aData.subscription),
      credits: formatCredits(aData),
      workspace: formatText(aData.organization || aData.workspace || aData.team_id),
      created: formatDate(aData.created_at),
      scopes: formatText(aData.scopes || aData.permissions),
      models: formatText(modelList),
      videos:
        typeof aData.video_count === "number" ? String(aData.video_count) : null,
    },
  };
}

export async function inspectKey(provider, key) {
  if (provider === "synthesia") return inspectSynthesia(key);
  if (provider === "ltx") return inspectLtx(key);
  return inspectGrok(key);
}
