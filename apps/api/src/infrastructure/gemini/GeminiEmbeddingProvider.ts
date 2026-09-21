import type { EmbeddingProvider } from "../ollama/EmbeddingProvider";

type EmbeddingTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

interface BatchResponse { embeddings?: Array<{ values?: unknown }> }

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly dimensions: number,
    private readonly timeoutMs: number,
    private readonly taskType: EmbeddingTask,
    private readonly maxAttempts = 3,
  ) {}

  async embedBatch(texts: readonly string[]): Promise<readonly (readonly number[])[]> {
    if (texts.length === 0) return [];
    const modelPath = `models/${this.model}`;
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await fetch(new URL(`models/${encodeURIComponent(this.model)}:batchEmbedContents`, this.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          // batchEmbedContents currently honors these per-request fields at the top level.
          body: JSON.stringify({ model: modelPath, requests: texts.map((text) => ({ model: modelPath, content: { parts: [{ text }] }, taskType: this.taskType, outputDimensionality: this.dimensions })) }),
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status !== 429 && response.status < 500) throw new NonRetryableGeminiEmbeddingError("Gemini rejected embedding request");
          throw new Error(`Gemini embedding returned ${response.status}`);
        }
        const body = await response.json() as BatchResponse;
        const vectors = body.embeddings?.map((item) => item.values);
        if (!vectors || vectors.length !== texts.length || vectors.some((vector) => !Array.isArray(vector) || vector.length !== this.dimensions || vector.some((value) => typeof value !== "number" || !Number.isFinite(value)))) {
          throw new NonRetryableGeminiEmbeddingError("Gemini returned invalid embeddings");
        }
        return vectors as number[][];
      } catch (error) {
        lastError = error;
        if (error instanceof NonRetryableGeminiEmbeddingError || attempt === this.maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** (attempt - 1), 1000)));
      } finally { clearTimeout(timeout); }
    }
    throw lastError;
  }
}

class NonRetryableGeminiEmbeddingError extends Error {}
