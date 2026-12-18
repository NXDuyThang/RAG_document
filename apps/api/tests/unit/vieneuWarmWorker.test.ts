import { EventEmitter } from "events";
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { VieNeuSpeechProvider } from "../../src/infrastructure/vieneu/VieNeuSpeechProvider";

jest.mock("child_process", () => ({ spawn: jest.fn() }));
function wav() {
  const b = Buffer.alloc(16044); b.write("RIFF"); b.writeUInt32LE(b.length - 8, 4); b.write("WAVE", 8);
  b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(16000, 40); return b;
}
describe("warm VieNeu CPU worker", () => {
  let directory: string, active: number, maximum: number;
  let outputs: string[], writes: string[], end: jest.Mock[], kill: jest.Mock[];
  let onWrite: undefined | ((child: EventEmitter, stdout: EventEmitter, output: string, text: string) => void);
  let onEnd: undefined | ((child: EventEmitter) => void);
  const providers: VieNeuSpeechProvider[] = [];
  const mockedSpawn = spawn as jest.Mock;
  const provider = (override = {}) => {
    const value = new VieNeuSpeechProvider({ python: path.join(directory, "python.exe"), script: path.join(directory, "runner.py"), modelDir: directory, modelId: "nano", voiceId: "vi", voiceName: "Việt", preset: "Minh Quân", threads: 4, steps: 8, seed: 42, timeoutMs: 1000, maxInputChars: 900, maxOutputBytes: 100000, maxAttempts: 1, keepAliveMs: 10000, ...override });
    providers.push(value); return value;
  };
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "vieneu-warm-test-"));
    for (const name of ["python.exe", "runner.py", "config.json"]) fs.writeFileSync(path.join(directory, name), "fixture");
    providers.length = 0; active = 0; maximum = 0; outputs = []; writes = []; end = []; kill = []; onWrite = undefined; onEnd = undefined; mockedSpawn.mockReset();
    mockedSpawn.mockImplementation((_executable, args) => {
      const output = args[args.indexOf("--output") + 1], child = new EventEmitter(), stdout = new EventEmitter(), stdin = new EventEmitter();
      outputs.push(output); active++; maximum = Math.max(maximum, active); child.once("close", () => active--);
      const finish = () => queueMicrotask(() => child.emit("close", 0));
      const write = jest.fn((payload: string) => {
        const text = JSON.parse(payload).text; writes.push(text);
        if (onWrite) onWrite(child, stdout, output, text);
        else { fs.writeFileSync(output, wav()); queueMicrotask(() => stdout.emit("data", Buffer.from('{"status":"done"}\n'))); }
        return true;
      });
      const closeInput = jest.fn(() => onEnd ? onEnd(child) : finish()), terminate = jest.fn(() => { finish(); return true; });
      end.push(closeInput); kill.push(terminate);
      Object.assign(stdin, { write, end: closeInput });
      queueMicrotask(() => stdout.emit("data", Buffer.from('{"status":"ready"}\n')));
      return Object.assign(child, { stdout, stdin, kill: terminate });
    });
  });
  afterEach(async () => {
    onEnd = undefined;
    await Promise.all(providers.map(value => value.close()));
    if (!path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error("Unsafe fixture path");
    fs.rmSync(directory, { recursive: true, force: true });
    expect(active).toBe(0);
  });
  it("reuses one model process across sequential and queued parts without sharing result files", async () => {
    const p = provider();
    const results = await Promise.all([p.synthesize("Phần thứ nhất"), p.synthesize("Phần thứ hai")]);
    expect(results.map(value => value.durationSeconds)).toEqual([1, 1]);
    expect(mockedSpawn).toHaveBeenCalledTimes(1); expect(maximum).toBe(1); expect(writes).toEqual(["Phần thứ nhất", "Phần thứ hai"]);
    expect(fs.existsSync(outputs[0]!)).toBe(false); expect(fs.existsSync(path.dirname(outputs[0]!))).toBe(true);
    expect(mockedSpawn.mock.calls[0]![1]).toContain("--session"); expect(mockedSpawn.mock.calls[0]![1]).not.toContain("Phần thứ nhất");
    await p.close(); expect(fs.existsSync(path.dirname(outputs[0]!))).toBe(false);
  });
  it("switches configuration only after the previous worker exits", async () => {
    await provider().synthesize("first"); await provider({ seed: 75 }).synthesize("second");
    expect(mockedSpawn).toHaveBeenCalledTimes(2); expect(maximum).toBe(1); expect(end[0]).toHaveBeenCalledTimes(1);
  });
  it("routes the selected preset to CUDA without reusing a CPU worker", async () => {
    await provider().synthesize("CPU");
    const gpu = provider({ cuda: true, additionalVoices: [{ id: "mai-anh", name: "Mai Anh" }] });
    await gpu.synthesize("GPU", "mai-anh");
    await gpu.synthesize("Cùng giọng", "mai-anh");
    expect(maximum).toBe(1);
    expect(mockedSpawn).toHaveBeenCalledTimes(2);
    const [, args, options] = mockedSpawn.mock.calls[1]!;
    expect(args).toContain("--cuda");
    expect(args[args.indexOf("--voice") + 1]).toBe("Mai Anh");
    expect(options.env.CUDA_VISIBLE_DEVICES).toBe(process.env.CUDA_VISIBLE_DEVICES);
    expect(options.env.HF_HUB_OFFLINE).toBe("1");
    await expect(gpu.synthesize("Unknown", "unknown")).rejects.toHaveProperty("reason", "INVALID_INPUT");
  });
  it("releases the model after idle and cold-starts the next request", async () => {
    const p = provider({ keepAliveMs: 5 }); await p.synthesize("first");
    for (let i = 0; i < 50 && (active || fs.existsSync(path.dirname(outputs[0]!))); i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(active).toBe(0); expect(fs.existsSync(path.dirname(outputs[0]!))).toBe(false);
    await p.synthesize("second"); expect(mockedSpawn).toHaveBeenCalledTimes(2);
  });
  it("waits for an idle-closing worker before loading the next model", async () => {
    let closing!: () => void, entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; });
    onEnd = child => { closing = () => child.emit("close", 0); entered(); };
    const p = provider({ keepAliveMs: 5 }); await p.synthesize("first"); await started;
    const next = p.synthesize("second"); await new Promise(resolve => setImmediate(resolve));
    expect(mockedSpawn).toHaveBeenCalledTimes(1); onEnd = undefined; closing(); await next;
    expect(maximum).toBe(1); expect(mockedSpawn).toHaveBeenCalledTimes(2);
  });
  it("kills an aborted active request and restarts safely for another request", async () => {
    let entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; });
    onWrite = () => entered(); const p = provider(), controller = new AbortController();
    const pending = p.synthesize("private", "vi", controller.signal).catch(error => error); await started; controller.abort();
    expect((await pending).reason).toBe("CANCELLED"); expect(kill[0]).toHaveBeenCalledTimes(1);
    onWrite = undefined; await p.synthesize("valid"); expect(mockedSpawn).toHaveBeenCalledTimes(2); expect(maximum).toBe(1);
  });
  it("retries a crashed session with unchanged seed and a fresh process", async () => {
    onWrite = child => { onWrite = undefined; queueMicrotask(() => child.emit("close", 1)); };
    await expect(provider({ maxAttempts: 2 }).synthesize("text")).resolves.toMatchObject({ durationSeconds: 1 });
    expect(mockedSpawn).toHaveBeenCalledTimes(2); expect(maximum).toBe(1);
    expect(mockedSpawn.mock.calls.every(([, args]) => args[args.indexOf("--seed") + 1] === "42")).toBe(true);
  });
  it("rejects malformed protocol without exposing source or allowing another child to overlap", async () => {
    onWrite = (_child, stdout) => queueMicrotask(() => stdout.emit("data", Buffer.from("private source text\n")));
    const error = await provider().synthesize("private source text").catch(value => value);
    expect(error.reason).toBe("PROCESS"); expect(error.message).not.toContain("private source"); expect(active).toBe(0);
  });
  it("does not retry invalid audio and cleans the cached worker", async () => {
    onWrite = (_child, stdout, output) => { fs.writeFileSync(output, "invalid"); queueMicrotask(() => stdout.emit("data", Buffer.from('{"status":"done"}\n'))); };
    await expect(provider({ maxAttempts: 3 }).synthesize("text")).rejects.toHaveProperty("reason", "AUDIO");
    expect(mockedSpawn).toHaveBeenCalledTimes(1); expect(active).toBe(0);
  });
  it("keeps the per-part timeout and kills a stalled warm inference", async () => {
    onWrite = () => undefined;
    await expect(provider({ timeoutMs: 20 }).synthesize("text")).rejects.toHaveProperty("reason", "TIMEOUT");
    expect(kill[0]).toHaveBeenCalledTimes(1); expect(active).toBe(0);
  });
  it("times out model initialization and removes its temporary directory before retry", async () => {
    mockedSpawn.mockImplementationOnce((_executable, args) => {
      const output = args[args.indexOf("--output") + 1], child = new EventEmitter(), stdout = new EventEmitter(), stdin = new EventEmitter();
      outputs.push(output); active++; maximum = Math.max(maximum, active); child.once("close", () => active--);
      Object.assign(stdin, { write: jest.fn(), end: () => queueMicrotask(() => child.emit("close", 0)) });
      return Object.assign(child, { stdout, stdin, kill: () => { queueMicrotask(() => child.emit("close", null)); return true; } });
    });
    const p = provider({ timeoutMs: 20 });
    await expect(p.synthesize("text")).rejects.toHaveProperty("reason", "TIMEOUT");
    expect(active).toBe(0); expect(fs.existsSync(path.dirname(outputs[0]!))).toBe(false);
    await expect(p.synthesize("valid")).resolves.toMatchObject({ durationSeconds: 1 });
  });
});
