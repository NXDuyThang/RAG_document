import { spawn } from "node:child_process";

process.loadEnvFile();

if (process.env.WEB_PORT === undefined) {
  throw new Error("Missing required environment variable: WEB_PORT");
}

const npmExecPath = process.env.npm_execpath;

if (npmExecPath === undefined) {
  throw new Error("Run this script through npm: npm run dev");
}

const services = [
  ["API", ["run", "dev", "--workspace", "@document-rag/api"]],
  [
    "Web",
    [
      "run",
      "dev",
      "--workspace",
      "@document-rag/web",
      "--",
      "--port",
      process.env.WEB_PORT,
    ],
  ],
];
const children = services.map(([name, args]) => ({
  name,
  process: spawn(process.execPath, [npmExecPath, ...args], {
    stdio: "inherit",
  }),
}));

let stopping = false;

function stop(exitCode) {
  if (stopping) {
    return;
  }

  stopping = true;
  for (const child of children) {
    if (!child.process.killed) {
      child.process.kill();
    }
  }
  process.exitCode = exitCode;
}

for (const child of children) {
  child.process.on("error", (error) => {
    console.error(`${child.name} failed to start: ${error.message}`);
    stop(1);
  });
  child.process.on("exit", (code, signal) => {
    if (!stopping) {
      console.error(
        `${child.name} stopped (${signal ?? `exit ${code ?? 1}`}).`,
      );
      stop(code ?? 1);
    }
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
