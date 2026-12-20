import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { createApiClient, validateApiUrl } from "../desktop/api.mjs";
import { remoteStore } from "../desktop/cloud.mjs";

test("validateApiUrl enforces https outside loopback dev", () => {
  assert.equal(
    validateApiUrl("https://autopush-backend.onrender.com/"),
    "https://autopush-backend.onrender.com",
  );
  assert.equal(
    validateApiUrl("http://127.0.0.1:8787/"),
    "http://127.0.0.1:8787",
  );
  assert.equal(
    validateApiUrl("http://localhost:8787"),
    "http://localhost:8787",
  );
  assert.throws(
    () => validateApiUrl("http://autopush-backend.onrender.com"),
    /https/i,
  );
  assert.throws(
    () => validateApiUrl("http://127.0.0.1:8787", { allowLoopback: false }),
    /https/i,
  );
  assert.throws(() => validateApiUrl("not-a-url"), /invalid/i);
});

test("createApiClient and remoteStore attach HTTP status codes to errors", async () => {
  const server = createServer((_req, res) => {
    res.writeHead(401, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "Session revoked." }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const api = createApiClient(baseUrl, () => "expired-token");
    await assert.rejects(
      () => api.googleRefresh({ refreshToken: "rt" }),
      (err) => err.status === 401 && /Session revoked/.test(err.message),
    );

    const store = remoteStore(baseUrl, () => "expired-token");
    await assert.rejects(
      () => store.get("ap-vault-0123456789abcdef0123456789abcdef"),
      (err) => err.status === 401 && /Session revoked/.test(err.message),
    );
    await assert.rejects(
      () => store.files("ap-clip-0123456789abcdef0123456789abcdef-"),
      (err) => err.status === 401 && /Session revoked/.test(err.message),
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
