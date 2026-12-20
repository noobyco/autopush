import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { stat, rename, rm, readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { setTimeout as delay } from "node:timers/promises";

const google = "https://www.googleapis.com";
const grok = "https://api.grok.com/v1/videos";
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
function post(data, key) {
  return {
    method: "POST",
    headers: { ...auth(key), "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}
export async function generate(job, key, save, path, sourcePath) {
  if (!key) throw Error("Connect your Grok account in Accounts.");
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
      await request(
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
      await request(grok + "/" + encodeURIComponent(job.request), {
        headers: auth(key),
      })
    ).json();
    if (result.status === "done") {
      const url = new URL(result.video.url);
      if (
        url.protocol !== "https:" ||
        result.video.respect_moderation === false
      )
        throw Error("Video unavailable.");
      const r = await request(url, { signal: AbortSignal.timeout(300000) });
      try {
        await pipeline(
          r.body,
          createWriteStream(path + ".part", { mode: 0o600 }),
        );
        await rename(path + ".part", path);
      } finally {
        await rm(path + ".part", { force: true });
      }
      return;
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
  return info.name || "Grok";
}
