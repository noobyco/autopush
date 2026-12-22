import { localEnv } from "./token.mjs";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function validateApiUrl(raw, { allowLoopback = true } = {}) {
  const value = String(raw || "").trim().replace(/\/+$/, "");
  if (!value) return "";
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Invalid AutoPush backend URL.");
  }
  if (parsed.protocol === "https:") return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  if (
    parsed.protocol === "http:" &&
    allowLoopback &&
    LOOPBACK_HOSTS.has(parsed.hostname)
  ) {
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  }
  throw new Error("AutoPush backend URL must use https://.");
}

export function apiUrl(env = process.env, root = process.cwd(), options = {}) {
  const file = localEnv(root);
  const raw = (env.AUTOPUSH_API_URL || file.AUTOPUSH_API_URL || "").trim();
  return raw ? validateApiUrl(raw, options) : "";
}

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function createApiClient(baseUrl, getToken = () => "", options = {}) {
  const clean = validateApiUrl(baseUrl, options);
  if (!clean) return { ready: false, baseUrl: "" };

  async function request(path, options = {}) {
    const token = getToken?.() || "";
    const headers = {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.auth !== false && token
        ? { authorization: `Bearer ${token}` }
        : {}),
      ...options.headers,
    };
    const res = await fetch(`${clean}${path}`, {
      ...options,
      headers,
      // Following one could send a password or a token to another host.
      redirect: "error",
      signal: options.signal || AbortSignal.timeout(60000),
    });
    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { error: text };
    }
    if (!res.ok) {
      throw httpError(
        json.error || json.message || `AutoPush API request failed (${res.status}).`,
        res.status,
      );
    }
    return json;
  }

  return {
    ready: true,
    baseUrl: clean,
    async register({ email, name, password }) {
      return request("/auth/register", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ email, name, password }),
      });
    },
    async login({ email, password }) {
      return request("/auth/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ email, password }),
      });
    },
    // Takes the token because the local session is already gone by then.
    async logout(token) {
      return request("/auth/logout", {
        method: "POST",
        auth: false,
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
    },
    async recover(email) {
      return request("/auth/recover", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ email }),
      });
    },
    async reset({ email, code, password }) {
      return request("/auth/reset", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ email, code, password }),
      });
    },
    async googleConfig() {
      return request("/oauth/google/config", { method: "GET", auth: false });
    },
    async googleExchange({ code, redirectUri, codeVerifier }) {
      return request("/oauth/google/exchange", {
        method: "POST",
        body: JSON.stringify({ code, redirectUri, codeVerifier }),
      });
    },
    async googleRefresh({ refreshToken }) {
      return request("/oauth/google/refresh", {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      });
    },
  };
}
