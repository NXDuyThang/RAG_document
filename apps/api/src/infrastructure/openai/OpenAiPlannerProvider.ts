import type { LlmProvider, LlmRequest } from "../ollama/LlmProvider";

/** Remote interpretation only. Never use this provider for document answers. */
export class OpenAiPlannerProvider implements LlmProvider {
  constructor(private readonly apiKey: string, private readonly model: string) {}

  async complete(request: LlmRequest): Promise<string> {
    if (!request.responseSchema || !request.maxOutputTokens) throw new Error("Planner schema and token budget required");
    request.signal?.throwIfAborted();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), request.timeoutMs);
    const started = performance.now();
    try {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        signal: request.signal ? AbortSignal.any([controller.signal, request.signal]) : controller.signal,
        body: JSON.stringify({
          model: this.model, store: false, max_output_tokens: request.maxOutputTokens,
          reasoning: { effort: "low" }, text: { format: { type: "json_object" } },
          input: [{ role: "system", content: `${request.systemPrompt}\nReturn one JSON object satisfying this schema. Omit optional fields rather than inventing values.\n${JSON.stringify(request.responseSchema)}` }, { role: "user", content: request.userPrompt }],
        }),
      });
      // Do not propagate upstream response bodies: they can contain private inputs.
      if (!response.ok) { await response.body?.cancel(); throw new Error(`OpenAI planner HTTP ${response.status}`); }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("OpenAI planner response missing");
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      try {
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          bytes += part.value.byteLength;
          if (bytes > 1_048_576) throw new Error("OpenAI planner response exceeded budget");
          chunks.push(part.value);
        }
      } finally { await reader.cancel(); }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        status?: string; output?: { type?: string; role?: string; content?: { type?: string; text?: string }[] }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      request.onMetrics?.({ openai_request_ms: performance.now() - started, openai_input_tokens: data.usage?.input_tokens, openai_output_tokens: data.usage?.output_tokens });
      if (data.status !== "completed" || !Array.isArray(data.output)) throw new Error("OpenAI planner response incomplete");
      const messages = data.output.filter((item) => item.type !== "reasoning");
      if (messages.length !== 1 || messages[0]?.type !== "message" || messages[0].role !== "assistant") throw new Error("OpenAI planner response invalid");
      const content = messages[0].content;
      if (!Array.isArray(content) || content.length !== 1 || content[0]?.type !== "output_text" || typeof content[0].text !== "string") throw new Error("OpenAI planner refused or returned no plan");
      const output = content[0].text;
      const parsed: unknown = JSON.parse(output);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("OpenAI planner JSON invalid");
      // SemanticConversationPlanner performs Zod validation and backend ACL checks.
      return output;
    } catch (error) {
      if (error instanceof Error && /^OpenAI planner /u.test(error.message)) throw error;
      throw new Error("OpenAI planner unavailable");
    } finally { clearTimeout(timer); controller.abort(); }
  }
}
