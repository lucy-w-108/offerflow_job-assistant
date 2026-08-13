import { spawn } from "node:child_process";

const children = [
  spawn(process.execPath, ["scripts/local-api.mjs"], { stdio: "inherit" }),
  spawn("npm", ["run", "dev:ui"], { stdio: "inherit" }),
];

let stopped = false;
function stop(code = 0) {
  if (stopped) return;
  stopped = true;
  for (const child of children) child.kill("SIGTERM");
  process.exit(code);
}

for (const child of children) {
  child.on("exit", (code, signal) => {
    if (!stopped && code && !signal) stop(code);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
