import { spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { createHash } from "crypto";
import { VieNeuSpeechError, type VieNeuFailure as Failure } from "./VieNeuSpeechError";
import { VieNeuWorker, vieNeuLaunch, type VieNeuWorkerOptions } from "./VieNeuWorker";
export { VieNeuSpeechError } from "./VieNeuSpeechError";
import type { SpeechProvider, SpeechResult } from "../elevenlabs/SpeechProvider";
import { wavDuration } from "../piper/PiperSpeechProvider";

interface Options extends VieNeuWorkerOptions {
  modelId: string;
  voiceId: string; voiceName: string;
  additionalVoices?: ReadonlyArray<{ id: string; name: string }>;
  maxAttempts?: number; maxQueue?: number; queueTimeoutMs?: number; keepAliveMs?: number;
}
/** One speech process at a time across CPU and CUDA; bounded FIFO and warm reuse. */
export class VieNeuSpeechProvider implements SpeechProvider {
  readonly model: string;
  readonly voiceId: string;
  readonly voices;
  private static tail: Promise<void> = Promise.resolve();
  private static waiting = 0;
  private static worker?: VieNeuWorker;
  constructor(private readonly options: Options) {
    this.voiceId = options.voiceId;
    this.voices = [{ id: options.voiceId, name: options.voiceName }, ...(options.additionalVoices ?? [])];
    this.model = `vieneu-${createHash("sha256").update(JSON.stringify({ pipeline: 2, modelId: options.modelId, modelDir: options.modelDir, preset: options.preset, steps: options.steps, seed: options.seed ?? 42, ...(options.cuda && { backend: "cuda" }) })).digest("hex")}`;
  }
  private async wait(previous: Promise<void>, signal?: AbortSignal) {
    if (signal?.aborted) throw new VieNeuSpeechError("CANCELLED");
    await new Promise<void>((resolve, reject) => {
      const abort = () => finish(new VieNeuSpeechError("CANCELLED"));
      const timer = setTimeout(() => finish(new VieNeuSpeechError("QUEUE_TIMEOUT")), this.options.queueTimeoutMs ?? 900000);
      const finish = (error?: Error) => { clearTimeout(timer); signal?.removeEventListener("abort", abort); if (error) reject(error); else resolve(); };
      signal?.addEventListener("abort", abort, { once: true });
      previous.then(() => finish(), () => finish(new VieNeuSpeechError("PROCESS")));
    });
  }
  async synthesize(text: string, voiceId = this.voiceId, signal?: AbortSignal): Promise<SpeechResult> {
    const preset = voiceId === this.voiceId ? this.options.preset : this.options.additionalVoices?.find(voice => voice.id === voiceId)?.name;
    if (!text.trim() || text.length > this.options.maxInputChars || !preset) throw new VieNeuSpeechError("INVALID_INPUT");
    if (signal?.aborted) throw new VieNeuSpeechError("CANCELLED");
    if (VieNeuSpeechProvider.waiting >= (this.options.maxQueue ?? 4)) throw new VieNeuSpeechError("QUEUE_FULL");
    const previous = VieNeuSpeechProvider.tail;
    let release!: () => void;
    VieNeuSpeechProvider.tail = new Promise<void>(resolve => { release = resolve; });
    VieNeuSpeechProvider.waiting++;
    try { await this.wait(previous, signal); }
    catch (error) { void previous.then(release); throw error; }
    finally { VieNeuSpeechProvider.waiting--; }
    try {
      for (let attempt = 1; ; attempt++) {
        if (signal?.aborted) throw new VieNeuSpeechError("CANCELLED");
        try {
          if ((this.options.keepAliveMs ?? 0) > 0) return await this.warm(text, preset, signal);
          await this.close();
          return await this.once(text, preset, signal);
        }
        catch (error) {
          if (!(error instanceof VieNeuSpeechError) || !["TIMEOUT", "PROCESS"].includes(error.reason) || attempt >= (this.options.maxAttempts ?? 2) || signal?.aborted) throw error;
          await this.wait(new Promise(resolve => setTimeout(resolve, Math.min(200 * attempt, 1000))), signal);
        }
      }
    } finally { VieNeuSpeechProvider.worker?.idleAfter(this.options.keepAliveMs ?? 0); release(); }
  }
  private async warm(text: string, preset: string, signal?: AbortSignal) {
    const key = createHash("sha256").update(JSON.stringify([this.model, preset, this.options.python, this.options.script, this.options.threads, this.options.maxInputChars, this.options.maxOutputBytes])).digest("hex");
    let worker = VieNeuSpeechProvider.worker;
    if (worker && (worker.key !== key || !worker.usable)) { await worker.close(); if (VieNeuSpeechProvider.worker === worker) VieNeuSpeechProvider.worker = undefined; worker = undefined; }
    if (!worker) { worker = await VieNeuWorker.start(key, { ...this.options, preset }, signal); VieNeuSpeechProvider.worker = worker; }
    return worker.synthesize(text, signal);
  }
  async close() {
    const worker = VieNeuSpeechProvider.worker;
    if (worker) { await worker.close(); if (VieNeuSpeechProvider.worker === worker) VieNeuSpeechProvider.worker = undefined; }
  }
  private async once(text: string, preset: string, signal?: AbortSignal): Promise<SpeechResult> {
    let directory: string | undefined;
    try {
      try { await fs.access(this.options.python); await fs.access(this.options.script); await fs.access(path.join(this.options.modelDir, "config.json")); }
      catch { throw new VieNeuSpeechError("RUNTIME"); }
      if (signal?.aborted) throw new VieNeuSpeechError("CANCELLED");
      directory = await fs.mkdtemp(path.join(os.tmpdir(), "document-vieneu-"));
      const output = path.join(directory, "audio.wav");
      await new Promise<void>((resolve, reject) => {
        const { args, env } = vieNeuLaunch({ ...this.options, preset }, output);
        const child = spawn(this.options.python, args, { shell: false, windowsHide: true, stdio: ["pipe", "ignore", "ignore"], env });
        let settled = false, failure: Failure | undefined;
        const stop = (reason: Failure) => { if (!failure) { failure = reason; child.kill("SIGKILL"); } };
        const abort = () => stop("CANCELLED");
        const timer = setTimeout(() => stop("TIMEOUT"), this.options.timeoutMs);
        const finish = (reason?: Failure) => { if (settled) return; settled = true; clearTimeout(timer); signal?.removeEventListener("abort", abort); if (failure || reason) reject(new VieNeuSpeechError(failure ?? reason!)); else resolve(); };
        child.once("error", () => finish("RUNTIME")); child.once("close", code => finish(code === 0 ? undefined : "PROCESS"));
        child.stdin.on("error", () => stop("PROCESS"));
        signal?.addEventListener("abort", abort, { once: true });
        if (signal?.aborted) abort();
        else child.stdin.end(JSON.stringify({ text }), "utf8");
      });
      if (signal?.aborted) throw new VieNeuSpeechError("CANCELLED");
      const stat = await fs.stat(output);
      if (!stat.isFile() || stat.size > this.options.maxOutputBytes) throw new VieNeuSpeechError("AUDIO");
      const content = await fs.readFile(output), duration = wavDuration(content);
      if (!Number.isFinite(duration) || duration <= 0) throw new VieNeuSpeechError("AUDIO");
      return { audioBase64: content.toString("base64"), contentType: "audio/wav", durationSeconds: duration, alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } };
    } catch (error) { throw error instanceof VieNeuSpeechError ? error : new VieNeuSpeechError("AUDIO"); }
    finally { if (directory) await fs.rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); }
  }
}
