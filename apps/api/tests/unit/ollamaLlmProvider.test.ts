import { OllamaLlmProvider } from "../../src/infrastructure/ollama/LlmProvider";

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
afterEach(() => jest.restoreAllMocks());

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
