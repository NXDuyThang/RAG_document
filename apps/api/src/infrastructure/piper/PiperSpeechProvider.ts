import { spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import type { SpeechProvider, SpeechResult } from "../elevenlabs/SpeechProvider";

export interface PiperVoiceConfig { id: string; name: string; modelPath: string; speakerId?: number }
interface Options { executable: string; modelPath: string; voiceId: string; voiceName: string; timeoutMs: number; maxOutputBytes: number; additionalVoices?: PiperVoiceConfig[] }

export function wavDuration(content: Buffer): number {
  if (content.length < 44 || content.toString("ascii", 0, 4) !== "RIFF" || content.toString("ascii", 8, 12) !== "WAVE" || content.readUInt32LE(4) + 8 !== content.length) throw new Error("Invalid WAV");
  let byteRate = 0; let blockAlign = 0; let dataSize = 0;
  for (let offset = 12; offset + 8 <= content.length;) {
    const size = content.readUInt32LE(offset + 4); const start = offset + 8;
    if (start + size > content.length) throw new Error("Truncated WAV");
    const kind = content.toString("ascii", offset, offset + 4);
    if (kind === "fmt ") {
      if (size < 16 || content.readUInt16LE(start) !== 1) throw new Error("Unsupported WAV");
      const channels = content.readUInt16LE(start + 2); const sampleRate = content.readUInt32LE(start + 4); const bits = content.readUInt16LE(start + 14);
      byteRate = content.readUInt32LE(start + 8); blockAlign = content.readUInt16LE(start + 12);
      if (!channels || !sampleRate || bits !== 16 || blockAlign !== channels * 2 || byteRate !== sampleRate * blockAlign) throw new Error("Invalid PCM");
    }
    if (kind === "data") dataSize += size;
    offset = start + size + size % 2;
  }
  if (!byteRate || !dataSize || dataSize % blockAlign) throw new Error("Empty WAV");
  return dataSize / byteRate;
}

export class PiperSpeechProvider implements SpeechProvider {
  readonly model: string;
  readonly voiceId: string;
  readonly voices;
  private readonly catalog: PiperVoiceConfig[];
  constructor(private readonly options: Options) {
    this.catalog = [{ id: options.voiceId, name: options.voiceName, modelPath: options.modelPath }, ...(options.additionalVoices ?? [])];
    if (new Set(this.catalog.map((voice) => voice.id)).size !== this.catalog.length) throw new Error("Duplicate Piper voice ID");
    this.model = `piper-${crypto.createHash("sha256").update(JSON.stringify(this.catalog.map(({ id, modelPath, speakerId }) => ({ id, modelPath, speakerId })))).digest("hex")}`;
    this.voiceId = options.voiceId; this.voices = this.catalog.map(({ id, name }) => ({ id, name }));
  }
  async synthesize(text: string, voiceId = this.voiceId): Promise<SpeechResult> {
    const voice = this.catalog.find((item) => item.id === voiceId);
    if (!text.trim() || !voice) throw new DependencyUnavailableError("Giọng đọc không khả dụng");
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "document-piper-"));
    const root = path.resolve(os.tmpdir()) + path.sep;
    if (!path.resolve(directory).startsWith(root)) throw new DependencyUnavailableError("Không thể chuẩn bị vùng tạo âm thanh");
    const output = path.join(directory, "audio.wav");
    try {
      await fs.access(voice.modelPath); await fs.access(`${voice.modelPath}.json`);
      if (voice.speakerId !== undefined) {
        const config = JSON.parse(await fs.readFile(`${voice.modelPath}.json`, "utf8")) as { num_speakers?: number };
        if (!Number.isInteger(voice.speakerId) || voice.speakerId < 0 || !Number.isInteger(config.num_speakers) || voice.speakerId >= config.num_speakers!) throw new Error("Invalid model speaker");
      }
      await new Promise<void>((resolve, reject) => {
        const args = ["--model", voice.modelPath, "--output_file", output, ...(voice.speakerId !== undefined ? ["--speaker", String(voice.speakerId)] : [])];
        const process = spawn(this.options.executable, args, { shell: false, windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
        let settled = false;
        const finish = (failed: boolean) => { if (settled) return; settled = true; clearTimeout(timer); if (failed) reject(new Error("Piper failed")); else resolve(); };
        const timer = setTimeout(() => { process.kill(); finish(true); }, this.options.timeoutMs);
        process.once("error", () => finish(true)); process.once("close", (code) => finish(code !== 0));
        process.stdin.on("error", () => { process.kill(); finish(true); });
        // Text is stdin data, never a shell argument. No document/provider output is logged.
        process.stdin.end(text.replace(/[\r\n]+/gu, " ") + "\n", "utf8");
      });
      const stat = await fs.stat(output);
      if (!stat.isFile() || stat.size > this.options.maxOutputBytes) throw new Error("Audio too large");
      const content = await fs.readFile(output);
      return { audioBase64: content.toString("base64"), contentType: "audio/wav", durationSeconds: wavDuration(content), alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } };
    } catch { throw new DependencyUnavailableError("Không thể tạo phiên bản âm thanh bằng bộ máy giọng đọc nội bộ"); }
    finally {
      await fs.rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  }
}
