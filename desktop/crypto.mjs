import {
  randomBytes,
  scryptSync,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";

const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function normalizeEmail(value) {
  const email = String(value || "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120)
    throw Error("Enter a valid email address.");
  return email;
}

export function displayName(name, email) {
  const label = String(name || "")
    .trim()
    .slice(0, 48);
  return label || email.split("@")[0];
}

export function requirePassword(password) {
  const value = String(password || "");
  if (value.length < 8 || value.length > 128)
    throw Error("Use a password of at least 8 characters.");
  return value;
}

export function deriveKey(password, salt) {
  return scryptSync(password, salt, 32, PARAMS);
}

export function encryptJson(data, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(data), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function decryptJson(blob, key) {
  if (!blob || blob.length < 29) throw Error("Cloud backup is unreadable.");
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  try {
    return JSON.parse(
      Buffer.concat([
        decipher.update(blob.subarray(28)),
        decipher.final(),
      ]).toString("utf8"),
    );
  } catch {
    throw Error("Wrong password for that AutoPush account.");
  }
}

export function packVault(data, password) {
  const salt = randomBytes(16);
  const payload = encryptJson(data, deriveKey(password, salt));
  return Buffer.concat([Buffer.from("AP1"), salt, payload]);
}

export function unpackVault(blob, password) {
  if (!blob || blob.length < 20 || blob.subarray(0, 3).toString() !== "AP1")
    throw Error("No AutoPush backup found for that email.");
  const salt = blob.subarray(3, 19);
  const data = decryptJson(blob.subarray(19), deriveKey(password, salt));
  return { data, salt, key: deriveKey(password, salt) };
}

export function packWithKey(data, salt, key) {
  return Buffer.concat([Buffer.from("AP1"), salt, encryptJson(data, key)]);
}

export function unpackVaultWithKey(blob, key) {
  if (!blob || blob.length < 20 || blob.subarray(0, 3).toString() !== "AP1")
    throw Error("No AutoPush backup found for that email.");
  const salt = blob.subarray(3, 19);
  return { data: decryptJson(blob.subarray(19), key), salt, key };
}

const CLIP_MAGIC = Buffer.from("APC1");
// Magic, IV and authentication tag stored in front of an encrypted clip.
export const CLIP_OVERHEAD = 32;

export function isEncryptedClip(blob) {
  return blob.length >= 32 && blob.subarray(0, 4).equals(CLIP_MAGIC);
}

// The job ID is authenticated so stored clips cannot be swapped with each other.
export function encryptClip(bytes, key, jobId) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(jobId));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([CLIP_MAGIC, iv, cipher.getAuthTag(), body]);
}

export function decryptClip(blob, key, jobId) {
  const decipher = createDecipheriv("aes-256-gcm", key, blob.subarray(4, 16));
  decipher.setAAD(Buffer.from(jobId));
  decipher.setAuthTag(blob.subarray(16, 32));
  return Buffer.concat([decipher.update(blob.subarray(32)), decipher.final()]);
}
