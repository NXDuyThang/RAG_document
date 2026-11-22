import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export async function assertDevelopmentPortsAvailable(services) {
  const used = new Set();
  for (const [name, value] of services) {
    const port = Number(value);
    if (!/^\d+$/.test(String(value)) || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`${name} port must be an integer between 1 and 65535.`);
    }
    if (used.has(port)) throw new Error(`API_PORT and WEB_PORT must be different (${port}).`);
    used.add(port);
    await new Promise((resolve, reject) => {
      const probe = net.createServer();
      probe.once("error", (error) => reject(new Error(error.code === "EADDRINUSE"
        ? `${name} port ${port} is already in use. Stop the existing project server before running npm run dev again; no new services were started.`
        : `Cannot check ${name} port ${port} (${error.code ?? "unknown error"}).`)));
      probe.listen({ port, exclusive: true }, () => probe.close((error) => error ? reject(error) : resolve()));
    });
  }
}

export async function terminateDevelopmentProcess(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform !== "win32") {
    child.kill("SIGTERM");
    return;
  }
  // npm launches cmd, watchers and servers on Windows; killing only npm leaves
  // descendants listening on the same ports after the launcher stops.
  await new Promise((resolve) => {
    const killer = spawn("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore", windowsHide: true });
    killer.once("error", () => { child.kill(); resolve(); });
    killer.once("exit", resolve);
  });
}

async function main() {
  process.loadEnvFile();
  const npmExecPath = process.env.npm_execpath;

  if (npmExecPath === undefined) {
    throw new Error("Run this script through npm: npm run dev");
  }

  await assertDevelopmentPortsAvailable([["API", process.env.API_PORT], ["Web", process.env.WEB_PORT]]);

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

  async function stop(exitCode) {
    if (stopping) {
      return;
    }

    stopping = true;
    process.exitCode = exitCode;
    await Promise.all(children.map((child) => terminateDevelopmentProcess(child.process)));
  }

  for (const child of children) {
    child.process.on("error", (error) => {
      console.error(`${child.name} failed to start: ${error.message}`);
      void stop(1);
    });
    child.process.on("exit", (code, signal) => {
      if (!stopping) {
        console.error(
          `${child.name} stopped (${signal ?? `exit ${code ?? 1}`}).`,
        );
        void stop(code ?? 1);
      }
    });
  }

  process.on("SIGINT", () => { void stop(0); });
  process.on("SIGTERM", () => { void stop(0); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
