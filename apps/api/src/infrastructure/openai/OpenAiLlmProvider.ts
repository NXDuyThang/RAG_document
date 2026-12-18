import { LlmOutputLimitError, type LlmMetrics, type LlmProvider, type LlmRequest, type LlmToolMessage, type LlmToolRequest } from "../ollama/LlmProvider";

type JsonObject = Record<string, unknown>;
const object = (value: unknown): value is JsonObject => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Stateless generation from text and optional images. Authorization stays in the caller. */
export class OpenAiLlmProvider implements LlmProvider {
  constructor(private readonly apiKey: string, private readonly model: string, private readonly defaultMaxOutputTokens = 2048, private readonly toolReasoningEffort: "none" | "minimal" | "low" | "medium" = "none") {}

  private async send(endpoint: "responses" | "chat/completions", body: JsonObject, request: { timeoutMs: number; signal?: AbortSignal; onMetrics?: (metrics: LlmMetrics) => void }): Promise<JsonObject> {
    request.signal?.throwIfAborted();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), request.timeoutMs);
    const started = performance.now();
    try {
      const response = await fetch(`https://api.openai.com/v1/${endpoint}`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        signal: request.signal ? AbortSignal.any([controller.signal, request.signal]) : controller.signal,
        body: JSON.stringify({ model: this.model, store: false, ...body }),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error(`OpenAI LLM HTTP ${response.status}`); }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("OpenAI LLM response missing");
      const chunks: Uint8Array[] = []; let size = 0;
      try {
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          size += part.value.byteLength;
          if (size > 1_048_576) throw new Error("OpenAI LLM response exceeded budget");
          chunks.push(part.value);
        }
      } finally { await reader.cancel(); }
      const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!object(data)) throw new Error("OpenAI LLM response invalid");
      const usage = object(data.usage) ? data.usage : {};
      const metrics: LlmMetrics = { openai_request_ms: performance.now() - started };
      for (const [key, value] of Object.entries({ openai_input_tokens: usage.input_tokens ?? usage.prompt_tokens, openai_output_tokens: usage.output_tokens ?? usage.completion_tokens })) {
        if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) metrics[key as keyof LlmMetrics] = value;
      }
      try { request.onMetrics?.(metrics); } catch { /* Telemetry must not affect generation. */ }
      return data;
    } catch (error) {
      if (error instanceof Error && /^OpenAI LLM /u.test(error.message)) throw error;
      throw new Error("OpenAI LLM unavailable");
    } finally { clearTimeout(timer); controller.abort(); }
  }

  private budget(tokens?: number) {
    const value = tokens ?? this.defaultMaxOutputTokens;
    if (!Number.isSafeInteger(value) || value < 1) throw new Error("OpenAI LLM token budget invalid");
    return value;
  }

  async complete(request: LlmRequest): Promise<string> {
    const json = Boolean(request.responseSchema || request.responseFormat === "json");
    const content = request.images?.length
      ? [{ type: "input_text", text: request.userPrompt }, ...request.images.map(image => ({
          type: "input_image", image_url: `data:${image.mimeType};base64,${image.base64}`, detail: "auto",
        }))]
      : request.userPrompt;
    const data = await this.send("responses", {
      max_output_tokens: this.budget(request.maxOutputTokens), reasoning: { effort: "low" },
      ...(json ? { text: { format: { type: "json_object" } } } : {}),
      input: [{ role: "system", content: `${request.systemPrompt}${request.responseSchema ? `\nReturn one JSON object satisfying this schema. Omit optional fields rather than inventing values.\n${JSON.stringify(request.responseSchema)}` : json ? "\nReturn one JSON object." : ""}` }, { role: "user", content }],
    }, request);
    if (data.status === "incomplete" && object(data.incomplete_details) && data.incomplete_details.reason === "max_output_tokens") throw new LlmOutputLimitError("OpenAI LLM completion exceeded token budget");
    if (data.status !== "completed" || !Array.isArray(data.output)) throw new Error("OpenAI LLM response incomplete");
    const messages = data.output.filter((item: unknown) => !object(item) || item.type !== "reasoning");
    const message: unknown = messages[0];
    if (messages.length !== 1 || !object(message) || message.type !== "message" || message.role !== "assistant" || !Array.isArray(message.content)) throw new Error("OpenAI LLM response invalid");
    const parts: string[] = [];
    for (const part of message.content as unknown[]) {
      if (!object(part) || part.type !== "output_text" || typeof part.text !== "string") throw new Error("OpenAI LLM refused or returned no text");
      parts.push(part.text);
    }
    const text = parts.join("").trim();
    if (!text) throw new Error("OpenAI LLM response empty");
    if (json) {
      let parsed: unknown;
      try { parsed = JSON.parse(text); } catch { throw new Error("OpenAI LLM JSON invalid"); }
      if (!object(parsed)) throw new Error("OpenAI LLM JSON invalid");
    }
    return text;
  }

  async callTools(request: LlmToolRequest): Promise<LlmToolMessage> {
    // The application's tool transcript has no vendor IDs. Rebuild stable IDs for
    // Chat Completions; never keep remote conversations or opaque reasoning state.
    const messages: JsonObject[] = [];
    const pending: { id: string; name: string }[] = [];
    let sequence = 0;
    for (const message of request.messages) {
      if (message.role === "tool") {
        const call = pending.shift();
        if (!call || call.name !== message.tool_name) throw new Error("OpenAI LLM tool transcript invalid");
        messages.push({ role: "tool", tool_call_id: call.id, content: message.content });
      } else if (message.tool_calls?.length) {
        const calls = message.tool_calls.map((call) => {
          const id = `call_${sequence++}`; pending.push({ id, name: call.function.name });
          return { id, type: "function", function: { name: call.function.name, arguments: JSON.stringify(call.function.arguments) } };
        });
        messages.push({ role: "assistant", content: message.content || null, tool_calls: calls });
      } else messages.push({ role: message.role, content: message.content });
    }
    if (pending.length) throw new Error("OpenAI LLM tool transcript incomplete");
    const data = await this.send("chat/completions", { messages, tools: request.tools.map((tool) => ({ type: "function", function: { ...tool.function, strict: false } })), max_completion_tokens: this.budget(request.maxOutputTokens), reasoning_effort: this.toolReasoningEffort }, request);
    const choice: unknown = Array.isArray(data.choices) && data.choices.length === 1 ? data.choices[0] : undefined;
    if (!object(choice)) throw new Error("OpenAI LLM tool response invalid");
    if (choice.finish_reason === "length") throw new LlmOutputLimitError("OpenAI LLM tool completion exceeded token budget");
    if (!["stop", "tool_calls"].includes(String(choice.finish_reason)) || !object(choice.message)) throw new Error("OpenAI LLM tool response incomplete");
    const message = choice.message;
    if (message.role !== "assistant" || message.refusal || (message.content !== null && typeof message.content !== "string")) throw new Error("OpenAI LLM tool response invalid");
    const calls = message.tool_calls;
    if (calls !== undefined && (!Array.isArray(calls) || !calls.length)) throw new Error("OpenAI LLM tool calls invalid");
    const parsedCalls = (Array.isArray(calls) ? calls : []).map((call: unknown) => {
      if (!object(call) || call.type !== "function" || !object(call.function) || typeof call.function.name !== "string" || typeof call.function.arguments !== "string" || !request.tools.some((tool) => tool.function.name === (call.function as JsonObject).name)) throw new Error("OpenAI LLM tool calls invalid");
      let args: unknown;
      try { args = JSON.parse(call.function.arguments); } catch { throw new Error("OpenAI LLM tool arguments invalid"); }
      if (!object(args)) throw new Error("OpenAI LLM tool arguments invalid");
      return { function: { name: call.function.name, arguments: args } };
    });
    if ((choice.finish_reason === "tool_calls") !== Boolean(parsedCalls.length)) throw new Error("OpenAI LLM tool finish reason invalid");
    return { role: "assistant", content: typeof message.content === "string" ? message.content : "", ...(parsedCalls.length ? { tool_calls: parsedCalls } : {}) };
  }
}
