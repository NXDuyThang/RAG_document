import { OllamaLlmProvider } from "../../src/infrastructure/ollama/LlmProvider";

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
afterEach(() => jest.restoreAllMocks());

test("reports only allowlisted finite model durations in milliseconds", async () => {
  jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message: { content: "PRIVATE ANSWER" }, load_duration: 12_000_000, prompt_eval_duration: 3_000_000, eval_duration: 80_000_000, total_duration: "PRIVATE", prompt: "PRIVATE INPUT" }));
  const onMetrics = jest.fn();
  await new OllamaLlmProvider("http://127.0.0.1:11434", "model", 1).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000, onMetrics });
  expect(onMetrics).toHaveBeenCalledWith({ ollama_load_ms: 12, ollama_prompt_ms: 3, ollama_generate_ms: 80 });
});

test("sends a non-streaming chat request and returns trimmed content", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message: { content: "  Tóm tắt  " } }));
  await expect(new OllamaLlmProvider("http://127.0.0.1:11434", "chat-model", 1).complete({ systemPrompt: "system", userPrompt: "user", timeoutMs: 1000 })).resolves.toBe("Tóm tắt");
  const [, init] = fetchMock.mock.calls[0]!; expect(JSON.parse(String(init?.body))).toEqual(expect.objectContaining({ model: "chat-model", stream: false, messages: [{ role: "system", content: "system" }, { role: "user", content: "user" }] }));
});

test("retries 5xx responses but not malformed successful responses", async () => {
  const retrying = jest.spyOn(global, "fetch").mockResolvedValueOnce(response(503, {})).mockResolvedValueOnce(response(200, { message: { content: "ok" } }));
  await expect(new OllamaLlmProvider("http://127.0.0.1:11434", "model", 2).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000 })).resolves.toBe("ok");
  expect(retrying).toHaveBeenCalledTimes(2); jest.restoreAllMocks();
  const malformed = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message: {} }));
  await expect(new OllamaLlmProvider("http://127.0.0.1:11434", "model", 3).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000 })).rejects.toThrow("invalid completion");
  expect(malformed).toHaveBeenCalledTimes(1);
});

test("aborts after the configured timeout", async () => {
  jest.spyOn(global, "fetch").mockImplementation(async (_input, init) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
  await expect(new OllamaLlmProvider("http://127.0.0.1:11434", "model", 1).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 5 })).rejects.toThrow("aborted");
});

test("requests native JSON output for structured RAG responses", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message: { content: "{}" } }));
  await new OllamaLlmProvider("http://127.0.0.1:11434", "model", 1).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000, responseFormat: "json" });
  const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
  expect(body.format).toBe("json");
});

test("passes a JSON schema and deterministic decoding to semantic interpretation", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message: { content: "{}" } }));
  const schema = { type: "object", properties: { action: { type: "string" } }, required: ["action"] };
  await new OllamaLlmProvider("http://127.0.0.1:11434", "model", 1).complete({ systemPrompt: "system", userPrompt: "user", responseSchema: schema, timeoutMs: 1000 });
  expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toMatchObject({ format: schema, options: { temperature: 0 } });
});

test("sends native read-only tool definitions and a bounded conversation to Ollama", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message: { role: "assistant", content: "", tool_calls: [{ function: { name: "read_document", arguments: { document_id: "doc" } } }] } }));
  const tools = [{ type: "function" as const, function: { name: "read_document", description: "read", parameters: { type: "object" } } }];
  const message = await new OllamaLlmProvider("http://127.0.0.1:11434", "local-model", 3, 12000).callTools({ messages: [{ role: "user", content: "read" }], tools, timeoutMs: 1000 });
  expect(message.tool_calls?.[0]?.function.name).toBe("read_document");
  expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toMatchObject({ model: "local-model", stream: false, think: false, tools, options: { num_ctx: 12000 } });
});

test.each([{ role: "system", content: "bad" }, { role: "assistant", content: "", tool_calls: [{ function: { name: "read_document", arguments: "invalid" } }] }])("rejects malformed native tool responses", async (message) => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { message }));
  await expect(new OllamaLlmProvider("http://127.0.0.1:11434", "model").callTools({ messages: [], tools: [], timeoutMs: 1000 })).rejects.toThrow("Invalid Ollama tool");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("does not retry or send a request once the overall Agent signal is aborted", async () => {
  const fetchMock = jest.spyOn(global, "fetch");
  const controller = new AbortController(); controller.abort();
  const provider = new OllamaLlmProvider("http://127.0.0.1:11434", "model");
  await expect(provider.complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000, signal: controller.signal })).rejects.toThrow();
  await expect(provider.callTools({ messages: [], tools: [], timeoutMs: 1000, signal: controller.signal })).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});

test("aborts an in-flight completion at the Agent deadline without retrying", async () => {
  const calls = jest.spyOn(global, "fetch").mockImplementation(async (_input, init) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5);
  try {
    await expect(new OllamaLlmProvider("http://127.0.0.1:11434", "model", 3).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000, signal: controller.signal })).rejects.toThrow("aborted");
    expect(calls).toHaveBeenCalledTimes(1);
  } finally { clearTimeout(timer); }
});
