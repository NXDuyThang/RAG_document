import { EventEmitter } from "events";
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { PiperSpeechProvider, wavDuration } from "../../src/infrastructure/piper/PiperSpeechProvider";

jest.mock("child_process", () => ({ spawn: jest.fn() }));
function wav() {
  const dataSize = 16000; const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF"); buffer.writeUInt32LE(buffer.length - 8, 4); buffer.write("WAVE", 8);
  buffer.write("fmt ", 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24); buffer.writeUInt32LE(16000, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36); buffer.writeUInt32LE(dataSize, 40); return buffer;
}
describe("local Piper Audio Version provider", () => {
  let directory: string; let output: string;
  let stdin: jest.Mock; let kill: jest.Mock;
  const mockedSpawn = spawn as jest.Mock;
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "piper-test-"));
    fs.writeFileSync(path.join(directory, "voice.onnx"), "fixture"); fs.writeFileSync(path.join(directory, "voice.onnx.json"), "{}");
    output = ""; stdin = jest.fn(); kill = jest.fn(); mockedSpawn.mockReset();
    mockedSpawn.mockImplementation((_executable, args) => {
      output = args[3]; const child = new EventEmitter();
      stdin.mockImplementation(() => { fs.writeFileSync(output, wav()); queueMicrotask(() => child.emit("close", 0)); });
      return Object.assign(child, { stdin: { on: jest.fn(), end: stdin }, kill });
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    const root = path.resolve(os.tmpdir()) + path.sep;
    if (!path.resolve(directory).startsWith(root)) throw new Error("Unsafe fixture directory");
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const provider = (directory: string, maxOutputBytes = 100000) => new PiperSpeechProvider({ executable: "piper", modelPath: path.join(directory, "voice.onnx"), voiceId: "vi", voiceName: "Tiếng Việt", timeoutMs: 20, maxOutputBytes });
  it("creates WAV with exact duration, no invented character timing and deletes its temporary output", async () => {
    const result = await provider(directory).synthesize("Nội dung tài liệu");
    expect(result).toMatchObject({ contentType: "audio/wav", durationSeconds: 1, alignment: { characters: [] } });
    expect(Buffer.from(result.audioBase64, "base64")).toEqual(wav());
    expect(fs.existsSync(path.dirname(output))).toBe(false);
    expect(mockedSpawn).toHaveBeenCalledWith("piper", ["--model", path.join(directory, "voice.onnx"), "--output_file", output], expect.objectContaining({ shell: false, windowsHide: true }));
  });
  it("passes sensitive or shell-like text only as stdin data", async () => {
    await provider(directory).synthesize('$(secret) "quoted"\nline');
    expect(stdin).toHaveBeenCalledWith('$(secret) "quoted" line\n', "utf8");
    expect(mockedSpawn.mock.calls[0][1]).not.toContain("$(secret)");
  });
  it("selects an additional model and speaker without exposing model paths in voice options", async () => {
    const modelPath = path.join(directory, "multi.onnx"); fs.writeFileSync(modelPath, "fixture"); fs.writeFileSync(`${modelPath}.json`, JSON.stringify({ num_speakers: 3 }));
    const instance = new PiperSpeechProvider({ executable: "piper", modelPath: path.join(directory, "voice.onnx"), voiceId: "vi", voiceName: "Mặc định", timeoutMs: 20, maxOutputBytes: 100000, additionalVoices: [{ id: "vi-2", name: "Giọng 2", modelPath, speakerId: 2 }] });
    expect(instance.voices).toEqual([{ id: "vi", name: "Mặc định" }, { id: "vi-2", name: "Giọng 2" }]);
    await instance.synthesize("Nội dung", "vi-2");
    expect(mockedSpawn).toHaveBeenCalledWith("piper", ["--model", modelPath, "--output_file", output, "--speaker", "2"], expect.objectContaining({ shell: false }));
    expect(instance.model).not.toContain(directory);
  });
  it("rejects speakers outside the model range before spawning", async () => {
    const modelPath = path.join(directory, "voice.onnx"); fs.writeFileSync(`${modelPath}.json`, JSON.stringify({ num_speakers: 2 }));
    const instance = new PiperSpeechProvider({ executable: "piper", modelPath, voiceId: "vi", voiceName: "Mặc định", timeoutMs: 20, maxOutputBytes: 100000, additionalVoices: [{ id: "vi-2", name: "Giọng 2", modelPath, speakerId: 2 }] });
    await expect(instance.synthesize("text", "vi-2")).rejects.toThrow("bộ máy giọng đọc nội bộ"); expect(mockedSpawn).not.toHaveBeenCalled();
  });
  it("invalidates generation cache identity when voice models/speakers change", () => {
    const options = { executable: "piper", modelPath: path.join(directory, "voice.onnx"), voiceId: "vi", voiceName: "Mặc định", timeoutMs: 20, maxOutputBytes: 100000 };
    const base = new PiperSpeechProvider(options);
    const extra = new PiperSpeechProvider({ ...options, additionalVoices: [{ id: "vi-2", name: "Giọng 2", modelPath: options.modelPath, speakerId: 1 }] });
    expect(extra.model).not.toBe(base.model);
    expect(() => new PiperSpeechProvider({ ...options, additionalVoices: [{ id: "vi", name: "Trùng", modelPath: options.modelPath }] })).toThrow("Duplicate Piper voice ID");
  });
  it("rejects unknown voices and missing model config before spawning", async () => {
    await expect(provider(directory).synthesize("text", "other")).rejects.toThrow("Giọng đọc không khả dụng");
    fs.unlinkSync(path.join(directory, "voice.onnx.json"));
    await expect(provider(directory).synthesize("text")).rejects.toThrow("bộ máy giọng đọc nội bộ");
    expect(mockedSpawn).not.toHaveBeenCalled();
  });
  it("rejects oversized output and malformed/truncated WAV", async () => {
    await expect(provider(directory, 100).synthesize("text")).rejects.toThrow("bộ máy giọng đọc nội bộ");
    expect(fs.existsSync(path.dirname(output))).toBe(false);
    expect(() => wavDuration(Buffer.from("invalid"))).toThrow();
    expect(() => wavDuration(wav().subarray(0, 100))).toThrow();
    const invalid = wav(); invalid.writeUInt32LE(1, 28);
    expect(() => wavDuration(invalid)).toThrow("Invalid PCM");
  });
  it("terminates a stalled engine and reports a safe error", async () => {
    mockedSpawn.mockImplementation((_executable, args) => {
      output = args[3]; const child = new EventEmitter();
      return Object.assign(child, { stdin: { on: jest.fn(), end: jest.fn() }, kill });
    });
    await expect(provider(directory).synthesize("private text")).rejects.toThrow("bộ máy giọng đọc nội bộ");
    expect(kill).toHaveBeenCalledTimes(1); expect(fs.existsSync(path.dirname(output))).toBe(false);
  });
  it("handles missing binaries without exposing engine errors", async () => {
    mockedSpawn.mockImplementation(() => { const child = new EventEmitter(); queueMicrotask(() => child.emit("error", new Error("secret path ENOENT"))); return Object.assign(child, { stdin: { on: jest.fn(), end: jest.fn() }, kill }); });
    await expect(provider(directory).synthesize("text")).rejects.toThrow("Không thể tạo phiên bản âm thanh");
  });
});
