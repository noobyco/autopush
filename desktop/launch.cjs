delete process.env.ELECTRON_RUN_AS_NODE;
process.exitCode =
  require("node:child_process").spawnSync(require("electron"), ["."], {
    stdio: "inherit",
  }).status ?? 1;
