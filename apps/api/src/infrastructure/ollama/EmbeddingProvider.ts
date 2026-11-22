export interface EmbeddingProvider {
  embedBatch(texts: readonly string[]): Promise<readonly (readonly number[])[]>;
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly baseUrl: string, private readonly model: string, private readonly timeoutMs: number, private readonly maxAttempts = 3, private readonly inputPrefix = "") {}
  async embedBatch(texts: readonly string[]): Promise<readonly (readonly number[])[]> { if (texts.length === 0) return []; let lastError: unknown; for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) { const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), this.timeoutMs); try { const response = await fetch(new URL("/api/embed", this.baseUrl), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: this.model, input: texts.map((text) => this.inputPrefix + text), truncate: false }), signal: controller.signal }); if (!response.ok) { if (response.status < 500) throw new NonRetryableEmbeddingError(); throw new Error(`Ollama returned ${response.status}`); } const body = await response.json() as { embeddings?: unknown }; if (!Array.isArray(body.embeddings) || !body.embeddings.every((vector) => Array.isArray(vector))) throw new NonRetryableEmbeddingError(); return body.embeddings as number[][]; } catch (error) { lastError = error; if (error instanceof NonRetryableEmbeddingError || attempt === this.maxAttempts) throw error; await new Promise((resolve) => setTimeout(resolve, Math.min(100 * 2 ** (attempt - 1), 1000))); } finally { clearTimeout(timeout); } } throw lastError; }
}
class NonRetryableEmbeddingError extends Error {}
