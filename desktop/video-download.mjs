import { open, rename, rm } from "node:fs/promises";
import { BlockList, isIP } from "node:net";

// Real clips are at most a few hundred megabytes.
export const MAX_VIDEO_BYTES = 1024 ** 3;
const MAX_REDIRECTS = 5;
const TIMEOUT = 300000;

const internal = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
]) {
  internal.addSubnet(address, prefix, "ipv4");
}
for (const [address, prefix] of [
  ["::", 96],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
]) {
  internal.addSubnet(address, prefix, "ipv6");
}

function isInternal(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  const family = isIP(host);
  return family
    ? internal.check(host, "ipv" + family)
    : /(^|\.)(localhost|local)$/.test(host);
}

// The URL comes from a provider's answer, so it can point anywhere.
function videoUrl(value, base) {
  const url = new URL(value, base);
  if (url.protocol !== "https:" || isInternal(url.hostname)) {
    throw Error("Provider returned an unsafe video URL.");
  }
  return url;
}

async function openVideo(address) {
  const signal = AbortSignal.timeout(TIMEOUT);
  let url = videoUrl(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url, { redirect: "manual", signal });
    const location = response.headers.get("location");
    if (response.ok && response.body) {
      return response;
    }
    await response.body?.cancel();
    if (response.status < 300 || response.status >= 400 || !location) {
      throw Error("Could not download the video (" + response.status + ").");
    }
    url = videoUrl(location, url);
  }
  throw Error("Could not download the video (too many redirects).");
}

// Never sends credentials: provider video URLs are signed by themselves.
export async function downloadVideo(address, path, maxBytes = MAX_VIDEO_BYTES) {
  const response = await openVideo(address);
  const part = path + ".part";
  async function* limited(body) {
    let size = 0;
    for await (const chunk of body) {
      size += chunk.length;
      if (size > maxBytes) {
        throw Error("The video is too large to download.");
      }
      yield chunk;
    }
  }
  // Opened before reading, so a refused video cannot create the file afterwards.
  const file = await open(part, "w", 0o600);
  try {
    await file.writeFile(limited(response.body)).finally(() => file.close());
    await rename(part, path);
  } finally {
    await rm(part, { force: true });
  }
}
