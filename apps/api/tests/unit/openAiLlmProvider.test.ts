import { OpenAiLlmProvider } from "../../src/infrastructure/openai/OpenAiLlmProvider";
import { createGenerationProvider } from "../../src/infrastructure/openai/createGenerationProvider";
import { LlmOutputLimitError, type LlmToolRequest } from "../../src/infrastructure/ollama/LlmProvider";
import type { Environment } from "../../src/config/env";
import { DocumentSummaryGenerator } from "../../src/domain/processing/DocumentSummaryGenerator";

const input = { systemPrompt: "Synthetic system", userPrompt: "Synthetic question", timeoutMs: 1000, maxOutputTokens: 2048 };
const textResponse = (text: string, extra: object = {}) => ({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }], usage: { input_tokens: 20, output_tokens: 10 }, ...extra });
const original = global.fetch;
afterEach(() => { global.fetch = original; });

test.each([false, true])("generates plain text or JSON with explicit budget and no storage: json=%s", async (json) => {
  const content = json ? '{"answer":"Synthetic"}' : "Synthetic summary";
  const mock = jest.fn(async () => new Response(JSON.stringify(textResponse(content)))); global.fetch = mock;
  const metrics = jest.fn();
  expect(await new OpenAiLlmProvider("secret-test", "configured").complete({ ...input, ...(json ? { responseFormat: "json" as const } : {}), onMetrics: metrics })).toBe(content);
  const [url, options] = mock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.openai.com/v1/responses");
  const body = JSON.parse(String(options.body));
  expect(body).toMatchObject({ model: "configured", store: false, max_output_tokens: 2048 });
  if (json) expect(body.text.format.type).toBe("json_object"); else expect(body).not.toHaveProperty("text");
  expect(metrics).toHaveBeenCalledWith({ openai_request_ms: expect.any(Number), openai_input_tokens: 20, openai_output_tokens: 10 });
});
test("supports the existing plain-text processing summary contract", async () => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(textResponse("Tóm tắt giả lập."))));
  const summary = new DocumentSummaryGenerator(new OpenAiLlmProvider("test", "configured", 1200), { enabled: true, model: "configured", timeoutMs: 1000, maxInputChars: 1000, maxOutputChars: 500 });
  expect(await summary.generate("Synthetic", ["Synthetic document"], 2)).toMatchObject({ status: "READY", model: "configured", contentRevision: 2, text: "Tóm tắt giả lập." });
  expect(JSON.parse(String((global.fetch as jest.Mock).mock.calls[0][1].body)).max_output_tokens).toBe(1200);
});
test("sends the attached PNG and JPEG to the configured Luna model as Responses image inputs", async () => {
  const mock = jest.fn(async () => new Response(JSON.stringify(textResponse('{"answer":"Ảnh mẫu","source_ids":[1,2]}'))));
  global.fetch = mock;
  const selection = createGenerationProvider({
    RAG_LLM_PROVIDER: "openai", OPENAI_CHAT_MODEL: "gpt-6-luna", OPENAI_API_KEY: "synthetic-key",
    OPENAI_CHAT_TIMEOUT_MS: 1000, OPENAI_CHAT_MAX_OUTPUT_TOKENS: 1000,
  } as Environment, { complete: jest.fn() });
  await expect(selection.llm.complete({ ...input, responseFormat: "json",
    images: [{ mimeType: "image/png", base64: "cG5n" }, { mimeType: "image/jpeg", base64: "anBn" }],
  })).resolves.toContain("Ảnh mẫu");
  const [url, options] = mock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.openai.com/v1/responses");
  const body = JSON.parse(String(options.body));
  expect(body).toMatchObject({ model: "gpt-6-luna", store: false });
  expect(body.input[1].content).toEqual([
    { type: "input_text", text: input.userPrompt },
    { type: "input_image", image_url: "data:image/png;base64,cG5n", detail: "auto" },
    { type: "input_image", image_url: "data:image/jpeg;base64,anBn", detail: "auto" },
  ]);
});
test.each([401, 403, 429, 500])("sanitizes HTTP %s with a single attempt", async (status) => {
  global.fetch = jest.fn(async () => new Response("PRIVATE", { status }));
  await expect(new OpenAiLlmProvider("test", "model").complete(input)).rejects.toThrow(`OpenAI LLM HTTP ${status}`);
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
test.each([
  { status: "incomplete" }, { output: [] }, { output: [null] },
  { output: [{ type: "message", role: "assistant", content: [{ type: "refusal", refusal: "PRIVATE" }] }] },
])("rejects unfinished/refused/malformed output %j", async (extra) => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(textResponse("test", extra))));
  await expect(new OpenAiLlmProvider("test", "model").complete(input)).rejects.toThrow(/OpenAI LLM/u);
});
test("reports output-limit errors rather than accepting partial JSON", async () => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(textResponse("{}", { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }))));
  await expect(new OpenAiLlmProvider("test", "model").complete(input)).rejects.toBeInstanceOf(LlmOutputLimitError);
});
test.each(["[]", "PRIVATE bad JSON", "null"])("rejects invalid JSON %s without echoing it", async (text) => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(textResponse(text))));
  await expect(new OpenAiLlmProvider("test", "model").complete({ ...input, responseFormat: "json" })).rejects.toThrow("OpenAI LLM JSON invalid");
});
test("supports cancellation and isolates telemetry failures", async () => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(textResponse("text"))));
  expect(await new OpenAiLlmProvider("test", "model").complete({ ...input, onMetrics: () => { throw new Error("metrics"); } })).toBe("text");
  const controller = new AbortController(); controller.abort();
  await expect(new OpenAiLlmProvider("test", "model").complete({ ...input, signal: controller.signal })).rejects.toThrow();
  global.fetch = jest.fn(async (_url, options) => new Promise<Response>((_resolve, reject) => options?.signal?.addEventListener("abort", () => reject(new Error("PRIVATE")), { once: true })));
  await expect(new OpenAiLlmProvider("test", "model").complete({ ...input, timeoutMs: 5 })).rejects.toThrow("OpenAI LLM unavailable");
});
test("enforces response and token budgets", async () => {
  global.fetch = jest.fn(async () => new Response("x".repeat(1_048_577)));
  await expect(new OpenAiLlmProvider("test", "model").complete(input)).rejects.toThrow("exceeded budget");
  await expect(new OpenAiLlmProvider("test", "model").complete({ ...input, maxOutputTokens: -1 })).rejects.toThrow("budget invalid");
});

const toolInput: LlmToolRequest = { messages: [{ role: "user", content: "Read synthetic" }], tools: [{ type: "function", function: { name: "read_document", description: "Read", parameters: { type: "object" } } }], timeoutMs: 1000, maxOutputTokens: 1024 };
const toolResponse = (message: object, finish_reason = "tool_calls") => ({ choices: [{ finish_reason, message: { role: "assistant", content: null, ...message } }], usage: { prompt_tokens: 30, completion_tokens: 12 } });
const call = { id: "remote-id", type: "function", function: { name: "read_document", arguments: '{"document_id":"synthetic"}' } };
test("rebuilds tool IDs and normalizes tool calls for the existing read-only agent", async () => {
  const mock = jest.fn(async () => new Response(JSON.stringify(toolResponse({ tool_calls: [call] })))); global.fetch = mock;
  const provider = new OpenAiLlmProvider("test", "configured");
  const result = await provider.callTools(toolInput);
  expect(result.tool_calls).toEqual([{ function: { name: "read_document", arguments: { document_id: "synthetic" } } }]);
  await provider.callTools({ ...toolInput, messages: [...toolInput.messages, result, { role: "tool", tool_name: "read_document", content: "Synthetic result" }] });
  const [url, options] = mock.mock.calls[1] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.openai.com/v1/chat/completions");
  const body = JSON.parse(String(options.body));
  expect(body).toMatchObject({ store: false, max_completion_tokens: 1024, reasoning_effort: "none" });
  expect(body.messages[1].tool_calls[0]).toMatchObject({ id: "call_0", type: "function" });
  expect(body.messages[2]).toMatchObject({ role: "tool", tool_call_id: "call_0", content: "Synthetic result" });
});
test.each([
  { ...call, function: { name: "delete_document", arguments: "{}" } },
  { ...call, function: { name: "read_document", arguments: "[]" } },
  { ...call, function: { name: "read_document", arguments: "PRIVATE bad JSON" } },
])("rejects unsupported tools and malformed arguments", async (bad) => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(toolResponse({ tool_calls: [bad] }))));
  await expect(new OpenAiLlmProvider("test", "model").callTools(toolInput)).rejects.toThrow(/OpenAI LLM tool/u);
});
test("accepts a finished tool plan without tool calls", async () => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(toolResponse({ content: "Enough evidence." }, "stop"))));
  expect(await new OpenAiLlmProvider("test", "model").callTools(toolInput)).toEqual({ role: "assistant", content: "Enough evidence." });
});
test("rejects mismatched tool output transcripts before any request", async () => {
  global.fetch = jest.fn();
  await expect(new OpenAiLlmProvider("test", "model").callTools({ ...toolInput, messages: [{ role: "tool", tool_name: "read_document", content: "bad" }] })).rejects.toThrow("transcript invalid");
  expect(global.fetch).not.toHaveBeenCalled();
});
test.each(["rag", "summary"] as const)("selects independent %s generation and accurate model metadata", (purpose) => {
  const local = { complete: jest.fn() };
  const config = { RAG_LLM_PROVIDER: "openai", AI_SUMMARY_PROVIDER: "openai", OPENAI_API_KEY: "test", OPENAI_CHAT_MODEL: "configured", OPENAI_CHAT_MAX_OUTPUT_TOKENS: 2048, OPENAI_CHAT_TIMEOUT_MS: 45000, AI_SUMMARY_TIMEOUT_MS: 60000 } as Environment;
  const selected = createGenerationProvider(config, local, purpose);
  expect(selected).toMatchObject({ provider: "openai", model: "configured", maxOutputTokens: 2048, timeoutMs: purpose === "summary" ? 60000 : 45000 });
  expect(selected.llm).toBeInstanceOf(OpenAiLlmProvider);
  expect(createGenerationProvider({ ...config, RAG_LLM_PROVIDER: "ollama", AI_SUMMARY_PROVIDER: "ollama", OLLAMA_CHAT_MODEL: "local" }, local, purpose).llm).toBe(local);
});
