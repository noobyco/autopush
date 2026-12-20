import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

// Chromium issues new byte-range requests when seeking within an MP4.
export async function clipResponse(request, file) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return new Response(null, { status: 404 });
  const { size } = info;
  const headers = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes" };
  const range = request.headers.get("range");
  let start = 0, end = size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    } else start = size;
    if (start > end) {
      return new Response(null, {
        status: 416,
        headers: { ...headers, "Content-Range": "bytes */" + size },
      });
    }
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(end - start + 1);
  const body = size && request.method !== "HEAD"
    ? Readable.toWeb(createReadStream(file, { start, end, signal: request.signal }))
    : null;
  return new Response(body, { status: range ? 206 : 200, headers });
}
