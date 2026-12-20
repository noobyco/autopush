import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function loadEnvFile(file) {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith("#")) continue;
    const i = text.indexOf("=");
    if (i < 1) continue;
    let value = text.slice(i + 1).trim();
    if (
      (value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('"') && value.endsWith('"'))
    )
      value = value.slice(1, -1);
    out[text.slice(0, i).trim()] = value;
  }
  return out;
}

export function localEnv(root = process.cwd()) {
  return {
    ...loadEnvFile(join(root, ".env")),
    ...loadEnvFile(join(root, ".env.local")),
  };
}

export function uploadthingToken(env = process.env, root = process.cwd()) {
  const file = localEnv(root);
  const token = (
    env.AUTOPUSH_UPLOADTHING_TOKEN ||
    env.UPLOADTHING_TOKEN ||
    file.AUTOPUSH_UPLOADTHING_TOKEN ||
    file.UPLOADTHING_TOKEN ||
    ""
  ).trim();
  return token || undefined;
}
