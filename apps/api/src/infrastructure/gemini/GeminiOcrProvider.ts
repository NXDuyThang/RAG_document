import type { OcrImageInput, OcrProvider } from "../ollama/OcrProvider";
import { normalizeOcrText } from "../ollama/OcrProvider";

interface GeminiResponse { candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }> }

export class GeminiOcrProvider implements OcrProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly maxImageBytes: number,
    private readonly maxAttempts = 2,
  ) {}

  async recognize(image: OcrImageInput): Promise<string> {
    if (image.content.length === 0 || image.content.length > this.maxImageBytes || !/^image\/(png|jpeg|jpg|webp|gif|avif|heic|heif)$/u.test(image.mimeType)) throw new Error("OCR image is invalid");
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await fetch(new URL(`models/${encodeURIComponent(this.model)}:generateContent`, this.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          body: JSON.stringify({ contents: [{ role: "user", parts: [
            { text: "Transcribe all visible text exactly in reading order. Preserve line breaks. Do not summarize, translate, explain, or invent text. Return an empty response when there is no readable text." },
            { inlineData: { mimeType: image.mimeType, data: image.content.toString("base64") } },
          ] }], generationConfig: { temperature: 0 } }),
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status !== 429 && response.status < 500) throw new NonRetryableGeminiOcrError("Gemini rejected OCR request");
          throw new Error(`Gemini OCR returned ${response.status}`);
        }
        const body = await response.json() as GeminiResponse;
        const output = body.candidates?.[0]?.content?.parts?.map((part) => typeof part.text === "string" ? part.text : "").join("");
        if (typeof output !== "string" || output.length > 100_000) throw new NonRetryableGeminiOcrError("Gemini returned invalid OCR response");
        return normalizeOcrText(output);
      } catch (error) {
        lastError = error;
        if (error instanceof NonRetryableGeminiOcrError || attempt === this.maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** (attempt - 1), 1000)));
      } finally { clearTimeout(timeout); }
    }
    throw lastError;
  }
}

class NonRetryableGeminiOcrError extends Error {}
