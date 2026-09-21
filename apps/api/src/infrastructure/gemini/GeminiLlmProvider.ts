import type { LlmProvider, LlmRequest } from "../ollama/LlmProvider";

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }>;
}

export class GeminiLlmProvider implements LlmProvider {
  constructor(private readonly baseUrl: string, private readonly apiKey: string, private readonly model: string, private readonly maxAttempts = 3) {}

  async complete(request: LlmRequest): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), request.timeoutMs);
      try {
        const response = await fetch(new URL(`models/${encodeURIComponent(this.model)}:generateContent`, this.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: request.systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: request.userPrompt }] }],
            generationConfig: { temperature: 0.2, ...(request.responseFormat === "json" ? { responseMimeType: "application/json" } : {}) },
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status !== 429 && response.status < 500) throw new NonRetryableGeminiError("Gemini rejected the completion request");
          throw new Error(`Gemini returned ${response.status}`);
        }
        const body = await response.json() as GeminiResponse;
        const content = body.candidates?.[0]?.content?.parts?.map((part) => typeof part.text === "string" ? part.text : "").join("").trim();
        if (!content) throw new NonRetryableGeminiError("Gemini returned an invalid completion");
        return content;
      } catch (error) {
        lastError = error;
        if (error instanceof NonRetryableGeminiError || attempt === this.maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(100 * 2 ** (attempt - 1), 1000)));
      } finally { clearTimeout(timeout); }
    }
    throw lastError;
  }
}

class NonRetryableGeminiError extends Error {}
