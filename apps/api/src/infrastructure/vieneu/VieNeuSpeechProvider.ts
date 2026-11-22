import { spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { createHash } from "crypto";
import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import type { SpeechProvider, SpeechResult } from "../elevenlabs/SpeechProvider";
import { wavDuration } from "../piper/PiperSpeechProvider";

interface Options {
  python: string; script: string; modelDir: string; modelId: string;
  voiceId: string; voiceName: string; preset: string;
  threads: number; steps: number; timeoutMs: number; maxInputChars: number; maxOutputBytes: number;
}

/** Constructor/catalogue are metadata-only; a CPU process exists only during synthesis. */
export class VieNeuSpeechProvider implements SpeechProvider {
  readonly model: string;
  readonly voiceId: string;
  readonly voices;
  private static active = false;
  constructor(private readonly options: Options) {
    this.voiceId = options.voiceId;
    this.voices = [{ id: options.voiceId, name: options.voiceName }];
    this.model = `vieneu-${createHash("sha256").update(JSON.stringify({ modelId: options.modelId, modelDir: options.modelDir, preset: options.preset, steps: options.steps })).digest("hex")}`;
  }
  async synthesize(text: string, voiceId = this.voiceId): Promise<SpeechResult> {
    if (!text.trim() || text.length > this.options.maxInputChars || voiceId !== this.voiceId) throw new DependencyUnavailableError("Giọng đọc hoặc nội dung VieNeu không hợp lệ");
    if (VieNeuSpeechProvider.active) throw new DependencyUnavailableError("VieNeu CPU đang xử lý tài liệu khác. Hãy thử lại sau.");
    VieNeuSpeechProvider.active = true;
    let directory: string | undefined;
    try {
      await fs.access(this.options.python); await fs.access(this.options.script); await fs.access(path.join(this.options.modelDir, "config.json"));
      directory = await fs.mkdtemp(path.join(os.tmpdir(), "document-vieneu-"));
      const output = path.join(directory, "audio.wav");
      await new Promise<void>((resolve, reject) => {
        const args = [this.options.script, "--model-dir", this.options.modelDir, "--output", output, "--voice", this.options.preset, "--threads", String(this.options.threads), "--steps", String(this.options.steps), "--max-input-chars", String(this.options.maxInputChars)];
        const child = spawn(this.options.python, args, { shell: false, windowsHide: true, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1", CUDA_VISIBLE_DEVICES: "-1", HF_HUB_OFFLINE: "1", HF_HUB_DISABLE_TELEMETRY: "1", OMP_NUM_THREADS: String(this.options.threads) } });
        let settled = false;
        let timedOut = false;
        const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, this.options.timeoutMs);
        const finish = (failed: boolean) => { if (settled) return; settled = true; clearTimeout(timer); if (failed || timedOut) reject(new Error("VieNeu failed")); else resolve(); };
        child.once("error", () => finish(true)); child.once("close", (code) => finish(code !== 0));
        child.stdin.on("error", () => { timedOut = true; child.kill("SIGKILL"); });
        child.stdin.end(JSON.stringify({ text }), "utf8");
      });
      const stat = await fs.stat(output);
      if (!stat.isFile() || stat.size > this.options.maxOutputBytes) throw new Error("Audio output invalid");
      const content = await fs.readFile(output);
      return { audioBase64: content.toString("base64"), contentType: "audio/wav", durationSeconds: wavDuration(content), alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } };
    } catch { throw new DependencyUnavailableError("Không thể tạo âm thanh bằng VieNeu CPU. Hãy kiểm tra cài đặt hoặc thử lại."); }
    finally {
      try { if (directory) await fs.rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); }
      finally { VieNeuSpeechProvider.active = false; }
    }
  }
}
