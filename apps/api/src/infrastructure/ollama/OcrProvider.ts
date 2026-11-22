export interface OcrImageInput {
  content: Buffer;
  mimeType: string;
  source: string;
}

export interface OcrProvider {
  recognize(image: OcrImageInput): Promise<string>;
}

export class OcrProviderError extends Error {
  constructor(
    readonly code: "OCR_RATE_LIMITED" | "OCR_UNAVAILABLE" | "OCR_TIMEOUT" | "OCR_CONFIGURATION" | "OCR_IMAGE_FAILED",
    message: string,
    readonly stopDocumentOcr = false,
  ) { super(message); }
}

export class OcrRequestLimiter {
  private active = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(private readonly concurrency: number) {
    if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error("Invalid OCR concurrency");
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.active < this.concurrency) this.active += 1;
    else await new Promise<void>((resolve) => this.waiting.push(resolve));

    try {
      return await work();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}

export class OllamaOcrProvider implements OcrProvider {
  private readonly limiter: OcrRequestLimiter;
  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly maxAttempts = 2,
    private readonly maxImageBytes = 5 * 1024 * 1024,
    private readonly contextLength = 8192,
    private readonly runtime: { concurrency?: number; numThreads?: number; gpuLayers?: number; keepAliveSeconds?: number } = {},
  ) {
    this.limiter = new OcrRequestLimiter(runtime.concurrency ?? 1);
  }

  async recognize(image: OcrImageInput): Promise<string> {
    if (image.content.length === 0 || image.content.length > this.maxImageBytes) throw new NonRetryableOcrError("OCR image size is invalid");
    if (!/^image\/(png|jpeg|jpg|webp)$/u.test(image.mimeType)) throw new NonRetryableOcrError("OCR image type is invalid");
    return this.limiter.run(() => this.infer(image));
  }

  private async infer(image: OcrImageInput): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await fetch(new URL("/api/chat", this.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            model: this.model,
            stream: false,
            think: false,
            keep_alive: this.runtime.keepAliveSeconds ?? 300,
            options: {
              temperature: 0, num_ctx: this.contextLength,
              ...((this.runtime.numThreads ?? 0) > 0 ? { num_thread: this.runtime.numThreads } : {}),
              ...((this.runtime.gpuLayers ?? -1) >= 0 ? { num_gpu: this.runtime.gpuLayers } : {}),
            },
            messages: [{
              role: "user",
              content: "Transcribe all visible text exactly in reading order. Preserve line breaks. Do not summarize, translate, explain, or invent text. Return an empty response when there is no readable text.",
              images: [image.content.toString("base64")],
            }],
          }),
        });
        if (!response.ok) {
          if (response.status < 500) throw new NonRetryableOcrError(`Ollama OCR returned ${response.status}`);
          throw new Error(`Ollama OCR returned ${response.status}`);
        }
        const body = await response.json() as { message?: { content?: unknown }; done_reason?: string };
        if (body.done_reason === "length") throw new NonRetryableOcrError("OCR output is incomplete; increase OCR context capacity");
        if (typeof body.message?.content !== "string" || body.message.content.length > 100_000) throw new NonRetryableOcrError("Invalid Ollama OCR response");
        return normalizeOcrText(body.message.content);
      } catch (error) {
        lastError = error;
        if (error instanceof NonRetryableOcrError || attempt === this.maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** (attempt - 1), 1000)));
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError;
  }
}

export function normalizeOcrText(value: string): string {
  return value.normalize("NFC").replace(/\r\n?/gu, "\n").split("\n")
    .map((line) => line.replace(/[ \t]+/gu, " ").trimEnd())
    .join("\n").replace(/\n{3,}/gu, "\n\n").trim();
}

class NonRetryableOcrError extends Error {}
