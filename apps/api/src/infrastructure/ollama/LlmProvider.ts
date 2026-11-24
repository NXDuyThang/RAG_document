export type LlmMetrics = Partial<Record<"ollama_load_ms" | "ollama_prompt_ms" | "ollama_generate_ms", number>>;
export interface LlmRequest {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  responseFormat?: "json";
  responseSchema?: Record<string, unknown>;
  signal?: AbortSignal;
  onMetrics?: (metrics: LlmMetrics) => void;
}

export interface LlmToolCall { function: { name: string; arguments: Record<string, unknown> } }
export interface LlmToolMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: LlmToolCall[];
  tool_name?: string;
}
export interface LlmTool { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }
export interface LlmToolRequest { messages: LlmToolMessage[]; tools: LlmTool[]; timeoutMs: number; signal?: AbortSignal; onMetrics?: (metrics: LlmMetrics) => void }

export interface LlmProvider {
  complete(request: LlmRequest): Promise<string>;
  callTools?(request: LlmToolRequest): Promise<LlmToolMessage>;
}

export class OllamaLlmProvider implements LlmProvider {
  constructor(private readonly baseUrl: string, private readonly model: string, private readonly maxAttempts = 3, private readonly contextLength = 8192) {}

  async complete(request: LlmRequest): Promise<string> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      request.signal?.throwIfAborted();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), request.timeoutMs);
      try {
        const response = await fetch(new URL("/api/chat", this.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: this.model, stream: false, think: false, messages: [{ role: "system", content: request.systemPrompt }, { role: "user", content: request.userPrompt }], options: { temperature: request.responseSchema ? 0 : 0.2, num_ctx: this.contextLength }, ...(request.responseSchema ? { format: request.responseSchema } : request.responseFormat === "json" ? { format: "json" } : {}) }),
          signal: request.signal ? AbortSignal.any([controller.signal, request.signal]) : controller.signal,
        });
        if (!response.ok) {
          if (response.status < 500) throw new NonRetryableLlmError("Ollama rejected the completion request");
          throw new Error(`Ollama returned ${response.status}`);
        }
        const body = await response.json() as { message?: { content?: unknown } };
        const content = body.message?.content;
        if (typeof content !== "string" || content.trim().length === 0) throw new NonRetryableLlmError("Ollama returned an invalid completion");
        reportMetrics(body, request.onMetrics);
        return content.trim();
      } catch (error) {
        lastError = error;
        if (request.signal?.aborted || error instanceof NonRetryableLlmError || attempt === this.maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(100 * 2 ** (attempt - 1), 1000)));
      } finally { clearTimeout(timeout); }
    }
    throw lastError;
  }

  async callTools(request: LlmToolRequest): Promise<LlmToolMessage> {
    request.signal?.throwIfAborted();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), request.timeoutMs);
    try {
      const response = await fetch(new URL("/api/chat", this.baseUrl), {
        method: "POST", headers: { "content-type": "application/json" },
        signal: request.signal ? AbortSignal.any([controller.signal, request.signal]) : controller.signal,
        body: JSON.stringify({ model: this.model, stream: false, think: false, messages: request.messages, tools: request.tools, options: { temperature: 0, num_ctx: this.contextLength } }),
      });
      if (!response.ok) throw new NonRetryableLlmError("Ollama tool request failed");
      const body = await response.json() as { message?: { role?: unknown; content?: unknown; tool_calls?: unknown } };
      const message = body.message;
      if (!message || message.role !== "assistant" || typeof message.content !== "string") throw new NonRetryableLlmError("Invalid Ollama tool response");
      if (message.tool_calls !== undefined && (!Array.isArray(message.tool_calls) || message.tool_calls.some((call: unknown) => {
        if (!call || typeof call !== "object") return true;
        const fn = (call as { function?: unknown }).function;
        return !fn || typeof fn !== "object" || typeof (fn as { name?: unknown }).name !== "string" || !(fn as { arguments?: unknown }).arguments || typeof (fn as { arguments?: unknown }).arguments !== "object" || Array.isArray((fn as { arguments?: unknown }).arguments);
      }))) throw new NonRetryableLlmError("Invalid Ollama tool calls");
      reportMetrics(body, request.onMetrics);
      return { role: "assistant", content: message.content, ...(message.tool_calls ? { tool_calls: (message.tool_calls as LlmToolCall[]).map((call) => ({ function: { name: call.function.name, arguments: call.function.arguments } })) } : {}) };
    } finally { clearTimeout(timeout); }
  }
}

class NonRetryableLlmError extends Error {}

function reportMetrics(body: object, listener?: (metrics: LlmMetrics) => void) {
  const values = body as Record<string, unknown>;
  const metrics: LlmMetrics = {};
  const fields = { load_duration: "ollama_load_ms", prompt_eval_duration: "ollama_prompt_ms", eval_duration: "ollama_generate_ms" } as const;
  for (const [source, target] of Object.entries(fields)) {
    const value = values[source];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) metrics[target] = value / 1_000_000;
  }
  try { listener?.(metrics); } catch { /* Observability never changes inference results. */ }
}
