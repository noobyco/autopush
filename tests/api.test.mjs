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

test("a redirect never carries a password, a token or a backup to another host", async (t) => {
  const listen = async (handler) => {
    const server = createServer(handler);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    return "http://127.0.0.1:" + server.address().port;
  };
  const leaked = [];
  const other = await listen((req, res) => {
    leaked.push(req.method + " " + req.url);
    res.end("{}");
  });
  const base = await listen((req, res) => {
    req.resume();
    res.writeHead(307, { location: other + req.url }).end();
  });
  const api = createApiClient(base, () => "session");
  const store = remoteStore(base, () => "session");
  for (const send of [
    () => api.login({ email: "a@b.co", password: "the-password" }),
    () => api.googleRefresh({ refreshToken: "refresh" }),
    () => api.logout("session"),
    () => store.get("ap-vault-x"),
    () => store.put("ap-vault-x", Buffer.from("vault")),
    () => store.files("ap-clip-"),
    () => store.usage(),
    () => store.remove("ap-clip-x"),
  ]) {
    await assert.rejects(send);
  }
  assert.deepEqual(leaked, []);
});

test("removing a stored object reports a failure, but not a missing object", async (t) => {
  let status = 200;
  const server = createServer((_req, res) => {
    res.writeHead(status).end("{}");
  });
  const stop = () => {
    server.closeAllConnections();
    server.close();
  };
  t.after(stop);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const store = remoteStore("http://127.0.0.1:" + server.address().port);
  await store.remove("ap-clip-x");
  status = 404;
  await store.remove("ap-clip-x");
  status = 502;
  await assert.rejects(store.remove("ap-clip-x"), { status: 502 });
  stop();
  await assert.rejects(store.remove("ap-clip-x"));
});
