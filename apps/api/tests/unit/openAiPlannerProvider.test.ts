import { OpenAiPlannerProvider } from "../../src/infrastructure/openai/OpenAiPlannerProvider";
import type { LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";
import { createPlannerProvider } from "../../src/infrastructure/openai/createPlannerProvider";
import type { Environment } from "../../src/config/env";

const input: LlmRequest = { systemPrompt: "Interpret only", userPrompt: "Synthetic question", timeoutMs: 1000, maxOutputTokens: 512, responseSchema: { type: "object" } };
const result = (overrides: object = {}) => ({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: '{"action":"clarify"}' }] }], usage: { input_tokens: 40, output_tokens: 12 }, ...overrides });
const original = global.fetch;
afterEach(() => { global.fetch = original; });
test("uses fixed official endpoint, no storage, bounded output and numeric metrics", async () => {
  const mock = jest.fn(async () => new Response(JSON.stringify(result())));
  global.fetch = mock;
  const metrics = jest.fn();
  expect(await new OpenAiPlannerProvider("test-key", "configured-model").complete({ ...input, onMetrics: metrics })).toBe('{"action":"clarify"}');
  const [url, options] = mock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.openai.com/v1/responses");
  expect(options.headers).toMatchObject({ authorization: "Bearer test-key" });
  expect(JSON.parse(String(options.body))).toMatchObject({ model: "configured-model", store: false, max_output_tokens: 512, text: { format: { type: "json_object" } } });
  expect(metrics).toHaveBeenCalledWith({ openai_request_ms: expect.any(Number), openai_input_tokens: 40, openai_output_tokens: 12 });
});
test.each([401, 403, 429, 500])("sanitizes upstream %s without retrying", async (status) => {
  const mock = jest.fn(async () => new Response("PRIVATE_KEY_OR_PROMPT", { status })); global.fetch = mock;
  await expect(new OpenAiPlannerProvider("test-key", "model").complete(input)).rejects.toThrow(`OpenAI planner HTTP ${status}`);
  expect(mock).toHaveBeenCalledTimes(1);
});
test.each([
  { status: "incomplete" }, { output: [] }, { output: [{ type: "function_call" }] },
  { output: [{ type: "message", role: "assistant", content: [{ type: "refusal", refusal: "PRIVATE" }] }] },
  { output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: "[]" }] }] },
])("rejects incomplete, refusal or unexpected output %j", async (overrides) => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(result(overrides))));
  await expect(new OpenAiPlannerProvider("test-key", "model").complete(input)).rejects.toThrow(/OpenAI planner/u);
});
test("sanitizes malformed responses and network errors", async () => {
  global.fetch = jest.fn(async () => new Response("PRIVATE invalid json"));
  await expect(new OpenAiPlannerProvider("key", "model").complete(input)).rejects.toThrow("OpenAI planner unavailable");
  global.fetch = jest.fn(async () => { throw new Error("PRIVATE key"); });
  await expect(new OpenAiPlannerProvider("key", "model").complete(input)).rejects.toThrow("OpenAI planner unavailable");
});
test("cancels timeout and caller abort without sending an extra request", async () => {
  global.fetch = jest.fn(async (_url, options) => new Promise<Response>((_resolve, reject) => options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true })));
  await expect(new OpenAiPlannerProvider("key", "model").complete({ ...input, timeoutMs: 5 })).rejects.toThrow("OpenAI planner unavailable");
  const controller = new AbortController(); controller.abort();
  await expect(new OpenAiPlannerProvider("key", "model").complete({ ...input, signal: controller.signal })).rejects.toThrow();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
test("rejects oversized response and missing planner contract", async () => {
  global.fetch = jest.fn(async () => new Response("x".repeat(1_048_577)));
  await expect(new OpenAiPlannerProvider("key", "model").complete(input)).rejects.toThrow("exceeded budget");
  await expect(new OpenAiPlannerProvider("key", "model").complete({ ...input, responseSchema: undefined })).rejects.toThrow("schema");
});
test.each([["ollama", "key", "ollama"], ["auto", "", "ollama"], ["auto", "key", "openai"], ["openai", "key", "openai"]])("selects %s with key presence, preserving answer provider", (mode, key, expected) => {
  const ollama = { complete: jest.fn() };
  const selected = createPlannerProvider({ RAG_PLANNER_PROVIDER: mode, OPENAI_API_KEY: key, OPENAI_PLANNER_MODEL: "model", OPENAI_PLANNER_TIMEOUT_MS: 8000, OPENAI_PLANNER_MAX_OUTPUT_TOKENS: 1024, OLLAMA_CHAT_MODEL: "local", RAG_PLANNER_TIMEOUT_MS: 30000, RAG_PLANNER_MAX_OUTPUT_TOKENS: 384 } as Environment, ollama);
  expect(selected.provider).toBe(expected);
  expect(selected.includeHistoryAnswers).toBe(true);
  if (expected === "ollama") expect(selected.llm).toBe(ollama);
  else expect(selected.llm).not.toBe(ollama);
});


test.each(['ollama','openai'] as const)('can opt out of prior answers for %s interpretation',provider=>{
 const selected=createPlannerProvider({RAG_PLANNER_PROVIDER:provider,OPENAI_API_KEY:'key',RAG_PLANNER_INCLUDE_HISTORY_ANSWERS:false} as Environment,{complete:jest.fn()});
 expect(selected.includeHistoryAnswers).toBe(false);
});
