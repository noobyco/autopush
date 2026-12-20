import { packager } from "@electron/packager";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { apiUrl } from "../desktop/api.mjs";

const url = apiUrl(process.env, process.cwd(), { allowLoopback: false });
if (url) {
  console.log(`Bundling public backend URL: ${url}`);
} else {
  console.warn(
    "AUTOPUSH_API_URL is not set. Packaged app will not connect to the AutoPush backend.",
  );
}

const platform = process.env.AUTOPUSH_PLATFORM || process.platform;
const arch = process.env.AUTOPUSH_ARCH || process.arch;
const iconPath = join(import.meta.dirname, "../desktop/brand/logo.png");
const canSetIcon =
  platform === "linux" || (platform === process.platform && platform !== "linux");

const paths = await packager({
  dir: ".",
  name: "AutoPush",
  platform,
  arch,
  out: process.env.AUTOPUSH_BUILD_DIR || "out",
  overwrite: true,
  prune: false,
  asar: true,
  ...(canSetIcon ? { icon: iconPath } : {}),
  ignore: /^\/(?!(desktop\/|desktop$|dist\/|dist$|package[.]json$)).+/,
  afterCopy: [
    async ({ buildPath }) => {
      if (url) {
        await writeFile(join(buildPath, "api.json"), JSON.stringify({ url }));
      }
    },
  ],
});
console.log(paths.join("\n"));
