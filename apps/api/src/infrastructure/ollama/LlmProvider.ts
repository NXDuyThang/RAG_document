export type LlmMetrics = Partial<Record<"ollama_load_ms" | "ollama_prompt_ms" | "ollama_generate_ms" | "ollama_prompt_tokens" | "ollama_generated_tokens" | "ollama_output_limit_hits" | "openai_request_ms" | "openai_input_tokens" | "openai_output_tokens", number>>;
export interface LlmImage {
  mimeType: "image/png" | "image/jpeg";
  base64: string;
}

export interface LlmRequest {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  maxOutputTokens?: number;
  responseFormat?: "json";
  responseSchema?: Record<string, unknown>;
  images?: readonly LlmImage[];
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
export interface LlmToolRequest { messages: LlmToolMessage[]; tools: LlmTool[]; timeoutMs: number; maxOutputTokens?: number; signal?: AbortSignal; onMetrics?: (metrics: LlmMetrics) => void }

export interface LlmProvider {
  complete(request: LlmRequest): Promise<string>;
  callTools?(request: LlmToolRequest): Promise<LlmToolMessage>;
}

export class OllamaLlmProvider implements LlmProvider {
  constructor(private readonly baseUrl: string, private readonly model: string, private readonly maxAttempts = 3, private readonly contextLength = 8192, private readonly runtime: { numThreads?: number; gpuLayers?: number; keepAliveSeconds?: number } = {}) {}

  private runtimeOptions(maxOutputTokens?: number) {
    if (maxOutputTokens !== undefined && (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1)) throw new NonRetryableLlmError("Invalid completion token budget");
    return {
      num_ctx: this.contextLength,
      ...(maxOutputTokens !== undefined ? { num_predict: maxOutputTokens } : {}),
      ...((this.runtime.numThreads ?? 0) > 0 ? { num_thread: this.runtime.numThreads } : {}),
      ...((this.runtime.gpuLayers ?? -1) >= 0 ? { num_gpu: this.runtime.gpuLayers } : {}),
    };
  }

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
          body: JSON.stringify({ model: this.model, stream: false, think: false, keep_alive: this.runtime.keepAliveSeconds ?? 900, messages: [{ role: "system", content: request.systemPrompt }, { role: "user", content: request.userPrompt, ...(request.images?.length ? { images: request.images.map(image => image.base64) } : {}) }], options: { temperature: request.responseSchema ? 0 : 0.2, ...this.runtimeOptions(request.maxOutputTokens) }, ...(request.responseSchema ? { format: request.responseSchema } : request.responseFormat === "json" ? { format: "json" } : {}) }),
          signal: request.signal ? AbortSignal.any([controller.signal, request.signal]) : controller.signal,
        });
        if (!response.ok) {
          if (response.status < 500) throw new NonRetryableLlmError("Ollama rejected the completion request");
          throw new Error(`Ollama returned ${response.status}`);
        }
        const body = await response.json() as { message?: { content?: unknown }; done?: unknown; done_reason?: unknown };
        reportMetrics(body, request.onMetrics);
        ensureFinished(body);
        const content = body.message?.content;
        if (typeof content !== "string" || content.trim().length === 0) throw new NonRetryableLlmError("Ollama returned an invalid completion");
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
        body: JSON.stringify({ model: this.model, stream: false, think: false, keep_alive: this.runtime.keepAliveSeconds ?? 900, messages: request.messages, tools: request.tools, options: { temperature: 0, ...this.runtimeOptions(request.maxOutputTokens) } }),
      });
      if (!response.ok) throw new NonRetryableLlmError("Ollama tool request failed");
      const body = await response.json() as { message?: { role?: unknown; content?: unknown; tool_calls?: unknown }; done?: unknown; done_reason?: unknown };
      reportMetrics(body, request.onMetrics);
      ensureFinished(body);
      const message = body.message;
      if (!message || message.role !== "assistant" || typeof message.content !== "string") throw new NonRetryableLlmError("Invalid Ollama tool response");
      if (message.tool_calls !== undefined && (!Array.isArray(message.tool_calls) || message.tool_calls.some((call: unknown) => {
        if (!call || typeof call !== "object") return true;
        const fn = (call as { function?: unknown }).function;
        return !fn || typeof fn !== "object" || typeof (fn as { name?: unknown }).name !== "string" || !(fn as { arguments?: unknown }).arguments || typeof (fn as { arguments?: unknown }).arguments !== "object" || Array.isArray((fn as { arguments?: unknown }).arguments);
      }))) throw new NonRetryableLlmError("Invalid Ollama tool calls");
      return { role: "assistant", content: message.content, ...(message.tool_calls ? { tool_calls: (message.tool_calls as LlmToolCall[]).map((call) => ({ function: { name: call.function.name, arguments: call.function.arguments } })) } : {}) };
    } finally { clearTimeout(timeout); }
  }
}

class NonRetryableLlmError extends Error {}
export class LlmOutputLimitError extends NonRetryableLlmError {}

function ensureFinished(body: { done?: unknown; done_reason?: unknown }) {
  if (body.done_reason === "length") throw new LlmOutputLimitError("Completion exceeded its token budget");
  if (body.done === false) throw new NonRetryableLlmError("Ollama returned an unfinished response");
}

function reportMetrics(body: object, listener?: (metrics: LlmMetrics) => void) {
  const values = body as Record<string, unknown>;
  const metrics: LlmMetrics = {};
  const fields = { load_duration: "ollama_load_ms", prompt_eval_duration: "ollama_prompt_ms", eval_duration: "ollama_generate_ms" } as const;
  for (const [source, target] of Object.entries(fields)) {
    const value = values[source];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) metrics[target] = value / 1_000_000;
  }
  for (const [source, target] of Object.entries({ prompt_eval_count: "ollama_prompt_tokens", eval_count: "ollama_generated_tokens" } as const)) {
    const value = values[source];
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) metrics[target] = value;
  }
  if (values.done_reason === "length") metrics.ollama_output_limit_hits = 1;
  try { listener?.(metrics); } catch { /* Observability never changes inference results. */ }
}
