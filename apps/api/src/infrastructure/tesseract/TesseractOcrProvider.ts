import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import { normalizeOcrText, OcrProviderError, OcrRequestLimiter, type OcrImageInput, type OcrProvider } from "../ollama/OcrProvider";

const execute = promisify(execFile);
export interface TesseractOcrConfig {
  executable: string;
  languages: string;
  dataPath?: string;
  pageSegmentation: string;
  threads: number;
  concurrency: number;
  timeoutMs: number;
  maxImageBytes: number;
  maxOutputBytes: number;
}

/** Basic local OCR only: no cloud fallback, shell, source paths or document instructions. */
export class TesseractOcrProvider implements OcrProvider {
  private readonly limiter: OcrRequestLimiter;
  constructor(private readonly config: TesseractOcrConfig) {
    this.limiter = new OcrRequestLimiter(config.concurrency);
  }

  async recognize(image: OcrImageInput): Promise<string> {
    if (!image.content.length || image.content.length > this.config.maxImageBytes || !/^image\/(png|jpeg|jpg|webp)$/u.test(image.mimeType)) {
      throw new OcrProviderError("OCR_IMAGE_FAILED", "OCR image is invalid");
    }
    return this.limiter.run(() => this.infer(image));
  }

  private async infer(image: OcrImageInput): Promise<string> {
    let directory: string | undefined;
    const temporaryRoot = path.resolve(os.tmpdir());
    try {
      directory = await fs.mkdtemp(path.join(temporaryRoot, "aihub-ocr-"));
      // Use server-generated paths; do not expose the source label in arguments or errors.
      const input = path.join(directory, `input.${image.mimeType === "image/png" ? "png" : image.mimeType === "image/webp" ? "webp" : "jpg"}`);
      await fs.writeFile(input, image.content, { mode: 0o600 });
      const args = [input, "stdout", "-l", this.config.languages, "--oem", "1", "--psm", this.config.pageSegmentation];
      if (this.config.dataPath) args.push("--tessdata-dir", this.config.dataPath);
      const { stdout } = await execute(this.config.executable, args, {
        shell: false, windowsHide: true, encoding: "utf8", timeout: this.config.timeoutMs,
        maxBuffer: this.config.maxOutputBytes, env: { ...process.env, OMP_THREAD_LIMIT: String(this.config.threads) },
      });
      return normalizeOcrText(stdout.replace(/\f/gu, "\n"));
    } catch (error) {
      const failure = error as { code?: string | number; killed?: boolean; stderr?: string };
      if (failure.code === "ENOENT" || failure.code === "EACCES" || /(?:Error opening data file|Failed loading language|Could not initialize tesseract)/iu.test(failure.stderr ?? "")) {
        throw new OcrProviderError("OCR_CONFIGURATION", "Tesseract executable or language data is unavailable", true);
      }
      if (failure.killed) throw new OcrProviderError("OCR_TIMEOUT", "Tesseract OCR timed out", true);
      throw new OcrProviderError("OCR_IMAGE_FAILED", "Tesseract could not recognize this image");
    } finally {
      if (directory && path.dirname(path.resolve(directory)) === temporaryRoot && path.basename(directory).startsWith("aihub-ocr-")) {
        await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  }
}
