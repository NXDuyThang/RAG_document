import { GeminiLlmProvider } from "../../src/infrastructure/gemini/GeminiLlmProvider";

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
afterEach(() => jest.restoreAllMocks());

test("sends system and user prompts without placing the API key in the URL", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { candidates: [{ content: { parts: [{ text: " Tóm tắt " }] } }] }));
  await expect(new GeminiLlmProvider("https://generativelanguage.googleapis.com/v1beta/", "secret-key", "gemini-2.5-flash", 1).complete({ systemPrompt: "system", userPrompt: "user", timeoutMs: 1000 })).resolves.toBe("Tóm tắt");
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent");
  expect(String(url)).not.toContain("secret-key");
  expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret-key");
  expect(JSON.parse(String(init?.body))).toEqual(expect.objectContaining({ systemInstruction: { parts: [{ text: "system" }] }, contents: [{ role: "user", parts: [{ text: "user" }] }] }));
});

test("retries rate limits and server errors but not invalid successful responses", async () => {
  const retrying = jest.spyOn(global, "fetch").mockResolvedValueOnce(response(429, {})).mockResolvedValueOnce(response(503, {})).mockResolvedValueOnce(response(200, { candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
  await expect(new GeminiLlmProvider("https://example.com/v1beta/", "key", "model", 3).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000 })).resolves.toBe("ok");
  expect(retrying).toHaveBeenCalledTimes(3); jest.restoreAllMocks();
  const malformed = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { candidates: [] }));
  await expect(new GeminiLlmProvider("https://example.com/v1beta/", "key", "model", 3).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000 })).rejects.toThrow("invalid completion");
  expect(malformed).toHaveBeenCalledTimes(1);
});

test("aborts after the configured timeout", async () => {
  jest.spyOn(global, "fetch").mockImplementation(async (_input, init) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
  await expect(new GeminiLlmProvider("https://example.com/v1beta/", "key", "model", 1).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 5 })).rejects.toThrow("aborted");
});

test("requests native JSON output for structured RAG responses", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { candidates: [{ content: { parts: [{ text: "{}" }] } }] }));
  await new GeminiLlmProvider("https://example.com/v1beta/", "key", "model", 1).complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000, responseFormat: "json" });
  const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
  expect(body.generationConfig.responseMimeType).toBe("application/json");
});
