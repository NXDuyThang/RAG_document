import { execFile } from "node:child_process";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = path.resolve(__dirname, "../../../..");
const launcher = "./scripts/dev.mjs";

async function runModule(code: string) {
  return run(process.execPath, ["--input-type=module", "-e", code], { cwd: root, timeout: 10000, windowsHide: true });
}

test.each(["API", "Web"])("rejects an occupied %s port before launching any services", async (name) => {
  const listener = createServer();
  await new Promise<void>((resolve) => listener.listen(0, resolve));
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  try {
    const result = await runModule(`import { assertDevelopmentPortsAvailable } from '${launcher}';
      try { await assertDevelopmentPortsAvailable([['${name}', '${address.port}']]); }
      catch (error) { console.log(error.message); }`);
    expect(result.stdout).toContain(`${name} port ${address.port} is already in use`);
    expect(result.stdout).toContain("no new services were started");
  } finally { await new Promise<void>((resolve) => listener.close(() => resolve())); }
});

test.each(["", "not-a-port", "-1", "0", "65536", "3.5"])("rejects invalid configured port %p", async (value) => {
  const result = await runModule(`import { assertDevelopmentPortsAvailable } from '${launcher}';
    try { await assertDevelopmentPortsAvailable([['API', ${JSON.stringify(value)}]]); }
    catch (error) { console.log(error.message); }`);
  expect(result.stdout).toContain("API port must be an integer between 1 and 65535");
});

test("rejects duplicate API and web ports and releases a successful probe", async () => {
  const listener = createServer();
  await new Promise<void>((resolve) => listener.listen(0, resolve));
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  const result = await runModule(`import { assertDevelopmentPortsAvailable } from '${launcher}';
    await assertDevelopmentPortsAvailable([['API', '${address.port}']]);
    await assertDevelopmentPortsAvailable([['Web', '${address.port}']]);
    console.log('probe released');
    try { await assertDevelopmentPortsAvailable([['API', '${address.port}'], ['Web', '${address.port}']]); }
    catch (error) { console.log(error.message); }`);
  expect(result.stdout).toContain("probe released");
  expect(result.stdout).toContain("API_PORT and WEB_PORT must be different");
});

test("the real launcher exits clearly on occupied ports without spawning npm", async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), "document-rag-launcher-"));
  const envFile = path.join(cwd, ".env");
  const listener = createServer();
  try {
    await new Promise<void>((resolve) => listener.listen(0, resolve));
    const address = listener.address();
    if (!address || typeof address === "string") throw new Error("Missing test port");
    await writeFile(envFile, `API_PORT=${address.port}\nWEB_PORT=3000\n`);
    const env: NodeJS.ProcessEnv = { ...process.env, npm_execpath: "must-not-be-spawned.cjs" };
    delete env.API_PORT;
    delete env.WEB_PORT;
    await expect(run(process.execPath, [path.resolve(root, launcher)], { cwd, timeout: 10000, windowsHide: true, env,
    })).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining(`API port ${address.port} is already in use`) });
  } finally {
    await new Promise<void>((resolve) => listener.close(() => resolve()));
    await rm(envFile, { force: true });
    await rmdir(cwd);
  }
});

test("Windows shutdown terminates the watcher and its server child", async () => {
  if (process.platform !== "win32") return;
  const result = await runModule(`import { spawn } from 'node:child_process';
    import { once } from 'node:events';
    import { terminateDevelopmentProcess } from '${launcher}';
    const watcherCode = "const {spawn}=require('node:child_process');const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});console.log(child.pid);setInterval(()=>{},1000);";
    const watcher = spawn(process.execPath, ['-e', watcherCode], { stdio: ['ignore','pipe','ignore'], windowsHide:true });
    const [bytes] = await once(watcher.stdout, 'data');
    const serverPid = Number(String(bytes).trim());
    try { await terminateDevelopmentProcess(watcher);
      let stopped = false;
      for (let attempt=0; attempt<100; attempt++) {
        try { process.kill(serverPid,0); } catch { stopped=true; break; }
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      console.log(JSON.stringify({serverStopped:stopped}));
    } finally { try { process.kill(serverPid); } catch {} watcher.kill(); }`);
  expect(result.stdout).toContain('"serverStopped":true');
});
