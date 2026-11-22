import type { OcrImageInput, OcrProvider } from "../ollama/OcrProvider";
import { normalizeOcrText, OcrProviderError, OcrRequestLimiter } from "../ollama/OcrProvider";

interface GeminiResponse {
  candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: unknown; thought?: boolean }> } }>;
}

export class GeminiOcrProvider implements OcrProvider {
  private readonly limiter: OcrRequestLimiter;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly maxImageBytes: number,
    private readonly maxAttempts = 2,
    concurrency = 1,
  ) {
    this.limiter = new OcrRequestLimiter(concurrency);
  }

  async recognize(image: OcrImageInput): Promise<string> {
    if (image.content.length === 0 || image.content.length > this.maxImageBytes || !/^image\/(png|jpeg|jpg|webp|gif|avif|heic|heif)$/u.test(image.mimeType)) throw new Error("OCR image is invalid");
    return this.limiter.run(() => this.infer(image));
  }

  private async infer(image: OcrImageInput): Promise<string> {
    const mimeType = image.mimeType === "image/jpg" ? "image/jpeg" : image.mimeType;
    const endpoint = new URL(`models/${encodeURIComponent(this.model)}:generateContent`, this.baseUrl.endsWith("/") ? this.baseUrl : this.baseUrl + "/");
    const requestBody = JSON.stringify({ contents: [{ role: "user", parts: [
      { text: "Transcribe all visible text exactly in reading order. Preserve line breaks. Do not summarize, translate, explain, or invent text. Return an empty response when there is no readable text." },
      { inlineData: { mimeType, data: image.content.toString("base64") } },
    ] }], generationConfig: { temperature: 0 } });
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          redirect: "manual",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          body: requestBody,
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status === 429) throw new OcrProviderError("OCR_RATE_LIMITED", "Gemini OCR rate limit reached", true);
          if ([401, 403, 404].includes(response.status)) throw new OcrProviderError("OCR_CONFIGURATION", "Gemini rejected OCR request", true);
          if (response.status < 500) throw new NonRetryableGeminiOcrError("Gemini rejected OCR request");
          throw new OcrProviderError("OCR_UNAVAILABLE", `Gemini OCR returned ${response.status}`, true);
        }
        const body = await response.json() as GeminiResponse;
        const candidate = body.candidates?.[0];
        if (candidate?.finishReason && candidate.finishReason !== "STOP") throw new NonRetryableGeminiOcrError("Gemini OCR did not complete transcription");
        if (candidate?.finishReason === "STOP" && !candidate.content?.parts) return "";
        const output = candidate?.content?.parts?.filter((part) => !part.thought).map((part) => typeof part.text === "string" ? part.text : "").join("");
        if (typeof output !== "string" || output.length > 100_000) throw new NonRetryableGeminiOcrError("Gemini returned invalid OCR response");
        return normalizeOcrText(output);
      } catch (error) {
        if (error instanceof OcrProviderError && error.code !== "OCR_UNAVAILABLE") throw error;
        lastError = error instanceof OcrProviderError ? error
          : controller.signal.aborted ? new OcrProviderError("OCR_TIMEOUT", "Gemini OCR timed out", true)
          : new OcrProviderError("OCR_UNAVAILABLE", "Gemini OCR unavailable", true);
        if (attempt === this.maxAttempts) throw lastError;
        await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** (attempt - 1), 1000)));
      } finally { clearTimeout(timeout); }
    }
    throw lastError;
  }
}

class NonRetryableGeminiOcrError extends OcrProviderError {
  constructor(message: string) { super("OCR_IMAGE_FAILED", message); }
}
