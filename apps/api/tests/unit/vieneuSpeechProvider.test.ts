import { EventEmitter } from "events";
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { VieNeuSpeechProvider } from "../../src/infrastructure/vieneu/VieNeuSpeechProvider";

jest.mock("child_process", () => ({ spawn: jest.fn() }));
function wav() {
  const buffer = Buffer.alloc(16044);
  buffer.write("RIFF"); buffer.writeUInt32LE(buffer.length - 8, 4); buffer.write("WAVE", 8);
  buffer.write("fmt ", 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24); buffer.writeUInt32LE(16000, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36); buffer.writeUInt32LE(16000, 40); return buffer;
}
describe("on-demand VieNeu CPU provider", () => {
  let directory: string; let output: string; let child: EventEmitter; let stdin: jest.Mock; let kill: jest.Mock;
  const mockedSpawn = spawn as jest.Mock;
  const provider = (overrides = {}) => new VieNeuSpeechProvider({ python: path.join(directory, "python.exe"), script: path.join(directory, "runner.py"), modelDir: directory, modelId: "nano-pinned", voiceId: "vi", voiceName: "Tiếng Việt", preset: "Minh Quân", threads: 4, steps: 8, timeoutMs: 100, maxInputChars: 1800, maxOutputBytes: 100000, maxAttempts: 1, queueTimeoutMs: 1000, ...overrides });
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "vieneu-test-")); output = "";
    for (const name of ["python.exe", "runner.py", "config.json"]) fs.writeFileSync(path.join(directory, name), "fixture");
    mockedSpawn.mockReset(); stdin = jest.fn(); kill = jest.fn(() => { queueMicrotask(() => child.emit("close", null)); return true; });
    mockedSpawn.mockImplementation((_exe, args) => {
      output = args[args.indexOf("--output") + 1]; child = new EventEmitter();
      stdin.mockImplementation(() => { fs.writeFileSync(output, wav()); queueMicrotask(() => child.emit("close", 0)); });
      return Object.assign(child, { stdin: { on: jest.fn(), end: stdin }, kill });
    });
  });
  afterEach(() => {
    const root = path.resolve(os.tmpdir()) + path.sep;
    if (!path.resolve(directory).startsWith(root)) throw new Error("Unsafe fixture directory");
    fs.rmSync(directory, { recursive: true, force: true });
  });
  it("does not launch a process when constructing or reading catalogue; voice identity changes with preset", () => {
    const instance = provider(); expect(instance.voices).toEqual([{ id: "vi", name: "Tiếng Việt" }]);
    expect(instance.model).not.toContain(directory);
    expect(provider({ preset: "Mai Anh" }).model).not.toBe(instance.model);
    expect(mockedSpawn).not.toHaveBeenCalled();
  });
  it("sends text only through stdin, uses CPU/offline settings and cleans output after measuring WAV", async () => {
    const text = 'Nội dung $(secret) "quoted"';
    expect(await provider().synthesize(text)).toMatchObject({ contentType: "audio/wav", durationSeconds: 1, alignment: { characters: [] } });
    expect(stdin).toHaveBeenCalledWith(JSON.stringify({ text }), "utf8");
    expect(mockedSpawn.mock.calls[0][1]).not.toContain(text);
    expect(mockedSpawn.mock.calls[0][2]).toMatchObject({ shell: false, windowsHide: true, env: { CUDA_VISIBLE_DEVICES: "-1", HF_HUB_OFFLINE: "1" } });
    expect(fs.existsSync(path.dirname(output))).toBe(false);
  });
  it("rejects invalid input, unknown voice and missing runtime without launching", async () => {
    await expect(provider().synthesize(" ")).rejects.toThrow();
    await expect(provider().synthesize("x".repeat(1801))).rejects.toThrow();
    await expect(provider().synthesize("text", "unknown")).rejects.toThrow();
    fs.unlinkSync(path.join(directory, "python.exe"));
    await expect(provider().synthesize("text")).rejects.toThrow("Không thể tạo âm thanh");
    expect(mockedSpawn).not.toHaveBeenCalled();
  });
  it("queues across provider instances and holds the slot until timeout termination closes the child", async () => {
    mockedSpawn.mockImplementation((_exe, args) => {
      output = args[args.indexOf("--output") + 1]; child = new EventEmitter();
      return Object.assign(child, { stdin: { on: jest.fn(), end: jest.fn() }, kill });
    });
    const pending = provider({ timeoutMs: 20 }).synthesize("text");
    const other = provider({ timeoutMs: 20 }).synthesize("other");
    const results = await Promise.allSettled([pending, other]);
    expect(results.every(result => result.status === "rejected")).toBe(true);
    expect(mockedSpawn).toHaveBeenCalledTimes(2);
    expect(kill).toHaveBeenCalledWith("SIGKILL");
    expect(fs.existsSync(path.dirname(output))).toBe(false);
  });
  it("rejects oversized or invalid audio and frees the slot for retry", async () => {
    await expect(provider({ maxOutputBytes: 20 }).synthesize("text")).rejects.toThrow();
    expect(fs.existsSync(path.dirname(output))).toBe(false);
    mockedSpawn.mockImplementation((_exe, args) => {
      output = args[args.indexOf("--output") + 1]; child = new EventEmitter();
      return Object.assign(child, { stdin: { on: jest.fn(), end: () => { fs.writeFileSync(output, "invalid"); queueMicrotask(() => child.emit("close", 0)); } }, kill });
    });
    await expect(provider().synthesize("text")).rejects.toThrow();
    expect(fs.existsSync(path.dirname(output))).toBe(false);
  });
  it("hides spawn failures and permits a later retry", async () => {
    mockedSpawn.mockImplementationOnce(() => { const failed = new EventEmitter(); queueMicrotask(() => failed.emit("error", new Error("secret runtime path"))); return Object.assign(failed, { stdin: { on: jest.fn(), end: jest.fn() }, kill }); });
    await expect(provider().synthesize("private")).rejects.toThrow("Không thể tạo âm thanh");
    await expect(provider().synthesize("retry")).resolves.toMatchObject({ durationSeconds: 1 });
  });
  it("retries a failed process once with the same seed and cleans each attempt", async () => {
    let failedOutput = "";
    mockedSpawn.mockImplementationOnce((_exe, args) => {
      failedOutput = args[args.indexOf("--output") + 1];
      const failed = new EventEmitter();
      return Object.assign(failed, { stdin: { on: jest.fn(), end: () => queueMicrotask(() => failed.emit("close", 1)) }, kill: jest.fn() });
    });
    await expect(provider({ maxAttempts: 2, seed: 73 }).synthesize("Nội dung thử")).resolves.toMatchObject({ durationSeconds: 1 });
    expect(mockedSpawn).toHaveBeenCalledTimes(2);
    for (const call of mockedSpawn.mock.calls) expect(call[1].slice(call[1].indexOf("--seed"), call[1].indexOf("--seed") + 2)).toEqual(["--seed", "73"]);
    expect(fs.existsSync(path.dirname(failedOutput))).toBe(false);
    expect(fs.existsSync(path.dirname(output))).toBe(false);
  });
  it("cancelled waiting requests do not free the CPU ahead of the active process", async () => {
    let release!: () => void, enter!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const texts: string[] = [];
    mockedSpawn.mockImplementation((_exe, args) => {
      const destination = args[args.indexOf("--output") + 1], instance = new EventEmitter();
      return Object.assign(instance, { stdin: { on: jest.fn(), end: (payload: string) => {
        const text = JSON.parse(payload).text; texts.push(text);
        const done = () => { fs.writeFileSync(destination, wav()); queueMicrotask(() => instance.emit("close", 0)); };
        if (text === "first") { release = done; enter(); } else done();
      } }, kill: jest.fn() });
    });
    const first = provider({ timeoutMs: 2000 }).synthesize("first"); await entered;
    const controller = new AbortController();
    const cancelled = provider().synthesize("cancelled", "vi", controller.signal).catch(error => error);
    const third = provider({ timeoutMs: 2000 }).synthesize("third");
    controller.abort(); expect((await cancelled).reason).toBe("CANCELLED");
    expect(mockedSpawn).toHaveBeenCalledTimes(1);
    release(); await Promise.all([first, third]);
    expect(texts).toEqual(["first", "third"]);
  });
  it("aborts an active process, waits for exit and does not retry cancelled speech", async () => {
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    mockedSpawn.mockImplementation((_exe, args) => {
      output = args[args.indexOf("--output") + 1]; child = new EventEmitter();
      return Object.assign(child, { stdin: { on: jest.fn(), end: entered }, kill });
    });
    const controller = new AbortController(), pending = provider({ maxAttempts: 3, timeoutMs: 2000 }).synthesize("private", "vi", controller.signal);
    const outcome = pending.catch(error => error); await started; controller.abort();
    expect((await outcome).reason).toBe("CANCELLED");
    expect(kill).toHaveBeenCalledTimes(1); expect(mockedSpawn).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(path.dirname(output))).toBe(false);
  });
  it("bounds waiting work and times out the queue without starting another child", async () => {
    const original = mockedSpawn.getMockImplementation()!;
    let entered!: () => void, release!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    mockedSpawn.mockImplementation((_exe, args) => {
      const destination = args[args.indexOf("--output") + 1], instance = new EventEmitter();
      return Object.assign(instance, { stdin: { on: jest.fn(), end: () => { release = () => { fs.writeFileSync(destination, wav()); instance.emit("close", 0); }; entered(); } }, kill: jest.fn() });
    });
    const first = provider({ timeoutMs: 2000 }).synthesize("first"); await started;
    const waiting = provider({ maxQueue: 1, queueTimeoutMs: 10 }).synthesize("waiting").catch(error => error);
    await expect(provider({ maxQueue: 1 }).synthesize("overflow")).rejects.toHaveProperty("reason", "QUEUE_FULL");
    expect((await waiting).reason).toBe("QUEUE_TIMEOUT"); expect(mockedSpawn).toHaveBeenCalledTimes(1);
    release(); await first;
    mockedSpawn.mockImplementation(original);
    await expect(provider().synthesize("later")).resolves.toMatchObject({ durationSeconds: 1 });
  });
});
