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
  const provider = (overrides = {}) => new VieNeuSpeechProvider({ python: path.join(directory, "python.exe"), script: path.join(directory, "runner.py"), modelDir: directory, modelId: "nano-pinned", voiceId: "vi", voiceName: "Tiếng Việt", preset: "Minh Quân", threads: 4, steps: 8, timeoutMs: 20, maxInputChars: 1800, maxOutputBytes: 100000, ...overrides });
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
  it("holds the CPU slot across provider instances until timeout termination closes the child", async () => {
    mockedSpawn.mockImplementation((_exe, args) => {
      output = args[args.indexOf("--output") + 1]; child = new EventEmitter();
      return Object.assign(child, { stdin: { on: jest.fn(), end: jest.fn() }, kill });
    });
    const pending = provider().synthesize("text");
    await expect(provider().synthesize("other")).rejects.toThrow("đang xử lý");
    await expect(pending).rejects.toThrow("Không thể tạo âm thanh");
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
});
