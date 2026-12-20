import { createHash, randomBytes } from "node:crypto";
import { resetFile, vaultKey, wrapFile } from "./cloud.mjs";
import {
  encryptJson,
  decryptJson,
  normalizeEmail,
  packVault,
  requirePassword,
  unpackVault,
  unpackVaultWithKey,
} from "./crypto.mjs";
import {
  loginUpdatedMessage,
  resetPasswordMessage,
  sendMail,
} from "./mail.mjs";

function codeHash(code) {
  return createHash("sha256").update(code).digest("hex");
}

export async function saveWrap(store, email, dek) {
  if (!store?.wrapKey) return;
  await store.put(
    wrapFile(email),
    encryptJson({ dek: Buffer.from(dek).toString("base64") }, store.wrapKey),
    "autopush.wrap",
    "application/octet-stream",
  );
}

async function loadWrap(store, email) {
  const blob = await store.get(wrapFile(email));
  if (!blob)
    throw Error(
      "Password recovery is not set up for this account. Sign in once with the current password first.",
    );
  const data = decryptJson(blob, store.wrapKey);
  return Buffer.from(data.dek, "base64");
}

export async function requestReset(store, email) {
  const address = normalizeEmail(email);
  if (!(await store.get(vaultKey(address))))
    throw Error("No AutoPush account found for that email.");
  await loadWrap(store, address);
  const code = randomBytes(5).toString("hex").slice(0, 8);
  await store.put(
    resetFile(address),
    Buffer.from(
      JSON.stringify({
        hash: codeHash(code),
        expires: Date.now() + 30 * 60 * 1000,
      }),
    ),
    "autopush.reset.json",
    "application/json",
  );
  await sendMail({ to: address, ...resetPasswordMessage(code) });
}

export async function completeReset(store, email, code, password) {
  const address = normalizeEmail(email);
  const next = requirePassword(password);
  const raw = await store.get(resetFile(address));
  if (!raw) throw Error("Request a new reset code first.");
  const ticket = JSON.parse(raw.toString("utf8"));
  if (ticket.expires < Date.now()) throw Error("That reset code has expired.");
  if (
    ticket.hash !==
    codeHash(
      String(code || "")
        .trim()
        .toLowerCase(),
    )
  )
    throw Error("That reset code is incorrect.");
  const dek = await loadWrap(store, address);
  const vault = await store.get(vaultKey(address));
  const { data } = unpackVaultWithKey(vault, dek);
  const packed = packVault(data, next);
  await store.put(
    vaultKey(address),
    packed,
    "autopush.vault",
    "application/octet-stream",
  );
  const opened = unpackVault(packed, next);
  await saveWrap(store, address, opened.key);
  await store.remove(resetFile(address)).catch(() => {});
  await sendMail({ to: address, ...loginUpdatedMessage(address, next) });
  return { email: address, name: data.name };
}
