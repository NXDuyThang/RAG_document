export interface LlmRequest {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  responseFormat?: "json";
}

export interface LlmProvider {
  complete(request: LlmRequest): Promise<string>;
}

export class OllamaLlmProvider implements LlmProvider {
  constructor(private readonly baseUrl: string, private readonly model: string, private readonly maxAttempts = 3) {}

  async complete(request: LlmRequest): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), request.timeoutMs);
      try {
        const response = await fetch(new URL("/api/chat", this.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: this.model, stream: false, messages: [{ role: "system", content: request.systemPrompt }, { role: "user", content: request.userPrompt }], options: { temperature: 0.2 }, ...(request.responseFormat === "json" ? { format: "json" } : {}) }),
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status < 500) throw new NonRetryableLlmError("Ollama rejected the completion request");
          throw new Error(`Ollama returned ${response.status}`);
        }
        const body = await response.json() as { message?: { content?: unknown } };
        const content = body.message?.content;
        if (typeof content !== "string" || content.trim().length === 0) throw new NonRetryableLlmError("Ollama returned an invalid completion");
        return content.trim();
      } catch (error) {
        lastError = error;
        if (error instanceof NonRetryableLlmError || attempt === this.maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(100 * 2 ** (attempt - 1), 1000)));
      } finally { clearTimeout(timeout); }
    }
    throw lastError;
  }
}

class NonRetryableLlmError extends Error {}
