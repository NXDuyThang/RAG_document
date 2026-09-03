export interface OcrImageInput {
  content: Buffer;
  mimeType: string;
  source: string;
}

export interface OcrProvider {
  recognize(image: OcrImageInput): Promise<string>;
}

export class OllamaOcrProvider implements OcrProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly maxAttempts = 2,
    private readonly maxImageBytes = 5 * 1024 * 1024,
  ) {}

  async recognize(image: OcrImageInput): Promise<string> {
    if (image.content.length === 0 || image.content.length > this.maxImageBytes) throw new NonRetryableOcrError("OCR image size is invalid");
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
            options: { temperature: 0 },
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
        const body = await response.json() as { message?: { content?: unknown } };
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
