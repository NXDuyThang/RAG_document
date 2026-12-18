import { spawn, type ChildProcess } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { StringDecoder } from "string_decoder";
import type { SpeechResult } from "../elevenlabs/SpeechProvider";
import { wavDuration } from "../piper/PiperSpeechProvider";
import { VieNeuSpeechError, type VieNeuFailure } from "./VieNeuSpeechError";

export interface VieNeuWorkerOptions {
  python: string; script: string; modelDir: string; preset: string; threads: number;
  steps: number; seed?: number; timeoutMs: number; maxInputChars: number; maxOutputBytes: number;
  cuda?: boolean;
}

export function vieNeuLaunch(options: VieNeuWorkerOptions, output: string) {
  const args = [options.script, "--model-dir", options.modelDir, "--output", output, "--voice", options.preset, "--threads", String(options.threads), "--steps", String(options.steps), "--seed", String(options.seed ?? 42), "--max-input-chars", String(options.maxInputChars)];
  if (options.cuda) args.push("--cuda");
  const env = { ...process.env, PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1", HF_HUB_OFFLINE: "1", HF_HUB_DISABLE_TELEMETRY: "1", OMP_NUM_THREADS: String(options.threads), ...(!options.cuda && { CUDA_VISIBLE_DEVICES: "-1" }) };
  return { args, env };
}
interface Pending {
  expected: "ready" | "done"; resolve(): void; reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>; signal?: AbortSignal; abort(): void;
}
async function removeWorkerDirectory(directory: string) {
  const target = path.resolve(directory);
  if (path.dirname(target) !== path.resolve(os.tmpdir()) || !path.basename(target).startsWith("document-vieneu-worker-")) throw new VieNeuSpeechError("RUNTIME");
  await fs.rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}

/** Private JSONL session; output file is owned by Node, never supplied in a message. */
export class VieNeuWorker {
  private readonly child: ChildProcess;
  private pending?: Pending;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private stopTimer?: ReturnType<typeof setTimeout>;
  private readonly exited: Promise<void>;
  private dead = false;
  private closing = false;
  private failure?: VieNeuFailure;
  private buffer = "";
  private readonly decoder = new StringDecoder("utf8");
  private constructor(readonly key: string, private readonly options: VieNeuWorkerOptions, private readonly directory: string) {
    const { args, env } = vieNeuLaunch(options, path.join(directory, "audio.wav"));
    this.child = spawn(options.python, [...args, "--session"], { shell: false, windowsHide: true, stdio: ["pipe", "pipe", "ignore"], env });
    this.child.stdout!.on("data", (chunk: Buffer) => this.receive(chunk));
    this.child.stdin!.on("error", () => this.stop("PROCESS"));
    this.child.once("error", () => { this.failure ??= "RUNTIME"; });
    this.exited = new Promise<void>(resolve => {
      this.child.once("close", () => {
        this.dead = true; this.closing = true;
        if (this.idleTimer) clearTimeout(this.idleTimer);
        if (this.stopTimer) clearTimeout(this.stopTimer);
        const pending = this.pending; this.clearPending();
        void removeWorkerDirectory(directory).catch(() => undefined).then(() => {
          pending?.reject(new VieNeuSpeechError(this.failure ?? "PROCESS")); resolve();
        });
      });
    });
  }
  static async start(key: string, options: VieNeuWorkerOptions, signal?: AbortSignal) {
    try { await fs.access(options.python); await fs.access(options.script); await fs.access(path.join(options.modelDir, "config.json")); }
    catch { throw new VieNeuSpeechError("RUNTIME"); }
    if (signal?.aborted) throw new VieNeuSpeechError("CANCELLED");
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "document-vieneu-worker-"));
    let worker: VieNeuWorker | undefined;
    try { worker = new VieNeuWorker(key, options, directory); await worker.waitFor("ready", signal); return worker; }
    catch (error) {
      if (worker) await worker.close(); else await removeWorkerDirectory(directory).catch(() => undefined);
      throw error instanceof VieNeuSpeechError ? error : new VieNeuSpeechError("RUNTIME");
    }
  }
  get usable() { return !this.dead && !this.closing; }
  touch() { if (this.idleTimer) clearTimeout(this.idleTimer); }
  idleAfter(milliseconds: number) {
    this.touch();
    if (this.usable) { this.idleTimer = setTimeout(() => { void this.close(); }, milliseconds); this.idleTimer.unref(); }
  }
  private clearPending() {
    const current = this.pending;
    if (current) { clearTimeout(current.timer); current.signal?.removeEventListener("abort", current.abort); }
    this.pending = undefined;
  }
  private stop(reason: VieNeuFailure) {
    if (this.dead || this.failure) return;
    this.failure = reason; this.closing = true; this.child.kill("SIGKILL");
  }
  private waitFor(expected: Pending["expected"], signal?: AbortSignal, text?: string) {
    if (!this.usable || this.pending) return Promise.reject(new VieNeuSpeechError("PROCESS"));
    return new Promise<void>((resolve, reject) => {
      const abort = () => this.stop("CANCELLED");
      const timer = setTimeout(() => this.stop("TIMEOUT"), this.options.timeoutMs);
      this.pending = { expected, resolve, reject, timer, signal, abort };
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      else if (text !== undefined) { try { this.child.stdin!.write(`${JSON.stringify({ text })}\n`, "utf8"); } catch { this.stop("PROCESS"); } }
    });
  }
  private receive(chunk: Buffer) {
    this.buffer += this.decoder.write(chunk);
    if (this.buffer.length > 1024) { this.stop("PROCESS"); return; }
    let newline: number;
    while ((newline = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, newline).trim(); this.buffer = this.buffer.slice(newline + 1);
      let status: unknown;
      try { status = (JSON.parse(line) as { status?: unknown })?.status; } catch { this.stop("PROCESS"); return; }
      const pending = this.pending;
      if (!pending || status !== pending.expected || this.failure) { this.stop("PROCESS"); return; }
      this.clearPending(); pending.resolve();
    }
  }
  async synthesize(text: string, signal?: AbortSignal): Promise<SpeechResult> {
    this.touch(); await this.waitFor("done", signal, text);
    if (signal?.aborted) { this.stop("CANCELLED"); await this.close(); throw new VieNeuSpeechError("CANCELLED"); }
    try {
      const output = path.join(this.directory, "audio.wav"), stat = await fs.stat(output);
      if (!stat.isFile() || stat.size > this.options.maxOutputBytes) throw new VieNeuSpeechError("AUDIO");
      const content = await fs.readFile(output), duration = wavDuration(content);
      if (!Number.isFinite(duration) || duration <= 0) throw new VieNeuSpeechError("AUDIO");
      await fs.unlink(output);
      return { audioBase64: content.toString("base64"), contentType: "audio/wav", durationSeconds: duration, alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } };
    } catch (error) {
      const reason = !this.usable ? "PROCESS" : "AUDIO"; await this.close();
      throw error instanceof VieNeuSpeechError ? error : new VieNeuSpeechError(reason);
    }
  }
  async close() {
    this.touch();
    if (!this.dead && !this.closing) {
      this.closing = true;
      if (this.pending) this.stop("CANCELLED");
      else { this.child.stdin!.end(); this.stopTimer = setTimeout(() => this.child.kill("SIGKILL"), Math.min(1000, this.options.timeoutMs)); }
    }
    await this.exited;
  }
}
