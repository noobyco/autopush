import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { downloadVideo } from "./video-download.mjs";
import { fitSettings, modelInfo, withoutGuesses } from "./models.mjs";

const google = "https://www.googleapis.com";
const grok = "https://api.grok.com/v1/videos";
const synthesia = "https://api.synthesia.io/v2/videos";
const ltx = "https://api.ltx.io/v2/text-to-video";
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
  const info = modelInfo(job.model);
  if (!info)
    throw Error("This version of AutoPush does not support this video model.");
  // The key follows the provider and the endpoint follows the model.
  if (info.provider !== (job.provider || "grok")) {
    throw Error("This model does not belong to the selected provider.");
  }
  if (!key) throw Error("Connect the selected provider in Accounts.");
  if (!job.request && !job.sourceId) {
    // Older versions queued jobs with values the model does not support.
    const { aspect_ratio } = job;
    Object.assign(job, fitSettings(job));
    if (job.image && info.startImage) {
      job.aspect_ratio = aspect_ratio;
    }
  }
  if (info.provider === "synthesia")
    return generateSynthesia(job, key, save, path);
  if (info.provider === "ltx") return generateLtx(job, key, save, path);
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
    recordGrokCost(job, result.usage);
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

const USD_TICKS = 10_000_000_000;
function recordGrokCost(job, usage) {
  const ticks = usage?.cost_in_usd_ticks;
  if (Number.isSafeInteger(ticks) && ticks >= 0) {
    job.cost = ticks / USD_TICKS;
    job.costSource = "grok";
  }
}

async function generateSynthesia(job, key, save, path) {
  if (!job.request) {
    // The script sets the length, and there is no resolution to choose.
    delete job.duration;
    delete job.resolution;
    const created = await (await providerRequest(synthesia, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: job.title,
        aspectRatio: job.aspect_ratio,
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
      job.aspect_ratio = withoutGuesses(job).aspect_ratio;
      delete job.resolution;
      job.duration = clockSeconds(result.duration);
      return downloadVideo(result.download, path);
    }
    if (!["in_progress", "approved"].includes(result.status)) throw Error("Synthesia job " + result.status + ".");
    await delay(5000);
  }
  throw Error("Still waiting for Synthesia. Resume to check again.");
}

// The docs only call this a string, so read a clock such as 0:01:30 and nothing
// else.
function clockSeconds(text) {
  if (!/^(\d+:)?\d+:\d+(\.\d+)?$/.test(text)) {
    return undefined;
  }
  const seconds = text
    .split(":")
    .reduce((total, part) => total * 60 + Number(part), 0);
  return Math.round(seconds * 10) / 10 || undefined;
}

const LTX_SHORT_SIDE = { "720p": 720, "1080p": 1080, "1440p": 1440, "4K": 2160 };
function ltxSize({ resolution, aspect_ratio }) {
  const [width, height] = aspect_ratio.split(":").map(Number);
  const scale = LTX_SHORT_SIDE[resolution] / Math.min(width, height);
  return width * scale + "x" + height * scale;
}

async function generateLtx(job, key, save, path) {
  if (!job.request) {
    const created = await (await providerRequest(ltx, {
      ...post({ prompt: job.prompt, model: job.model, duration: job.duration, resolution: ltxSize(job) }, key),
    })).json();
    if (!created.id) throw Error("LTX did not return a job ID.");
    job.request = created.id;
    save();
  }
  for (let i = 0; i < 360; i++) {
    const { status, result, error } = await (await providerRequest(ltx + "/" + encodeURIComponent(job.request), { headers: auth(key) })).json();
    if (status === "completed") {
      if (!result?.video_url) throw Error("LTX completed without a video URL.");
      return downloadVideo(result.video_url, path);
    }
    // LTX shares no balance, so this text is how a user learns it ran out.
    if (!["pending", "processing"].includes(status)) throw Error("LTX job " + status + (error?.message ? ": " + String(error.message).slice(0, 350) : "."));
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

const rejected = (message) => Object.assign(Error(message), { rejected: true });

// Reads what a key gives access to, without creating anything.
async function inspect(title, url, headers, accepted = []) {
  let response;
  try {
    response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
  } catch {
    throw Error(
      `Cannot reach ${title}. Check your connection and try again.`,
    );
  }
  if ([401, 403].includes(response.status))
    throw rejected(
      `${title} rejected this key. Check the key and its permissions.`,
    );
  if (!response.ok && !accepted.includes(response.status))
    throw Error(
      `${title} verification failed (${response.status}). Try again later.`,
    );
  return response.json().catch(() => ({}));
}

const text = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

function dateText(value) {
  const date = new Date(text(value) ?? NaN);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleDateString();
}

async function inspectGrok(key) {
  const info = await inspect(
    "Grok",
    "https://api.grok.com/v1/api-key",
    auth(key),
  );
  if (info.api_key_blocked || info.api_key_disabled || info.team_blocked)
    throw rejected("This key or its team is disabled or blocked.");
  return {
    name: text(info.name),
    details: {
      name: text(info.name),
      key: text(info.redacted_api_key),
      team: text(info.team_id),
      created: dateText(info.create_time),
      access: Array.isArray(info.acls)
        ? text(info.acls.filter(text).join(", "))
        : undefined,
    },
  };
}

function creditsText({ available, total, unit } = {}) {
  const [left, all] = [available, total].map((amount) =>
    /^-?\d+(\.\d+)?$/.test(text(amount))
      ? Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })
      : undefined,
  );
  return left && all
    ? `${left} of ${all} ${text(unit) ?? "credits"} left`
    : undefined;
}

async function inspectSynthesia(key) {
  const [, billing] = await Promise.all([
    inspect("Synthesia", synthesia + "?limit=1", { Authorization: key }),
    // The balance is extra: a key that makes videos is fine without it.
    inspect(
      "Synthesia",
      "https://developers.synthesia.io/api/billing/credits",
      auth(key),
    ).catch(() => ({})),
  ]);
  return {
    details: {
      credits: creditsText(billing.credits),
      period: dateText(billing.period?.endsAt),
    },
  };
}

// LTX has no endpoint for keys. Asking for a job that does not exist is free
// and answers 401 for a bad key and 404 for a good one.
async function inspectLtx(key) {
  await inspect("LTX", ltx + "/" + "0".repeat(32), auth(key), [404]);
  return { details: {} };
}

const inspectors = {
  grok: inspectGrok,
  synthesia: inspectSynthesia,
  ltx: inspectLtx,
};
export async function inspectKey(provider, key) {
  if (!key || /\s/.test(key)) {
    throw Error("Enter a valid API key.");
  }
  return inspectors[provider](key);
}
