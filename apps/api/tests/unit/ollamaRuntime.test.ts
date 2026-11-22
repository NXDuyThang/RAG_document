import { env } from "../../src/config/env";
import { createOcrProvider } from "../../src/infrastructure/createOcrProvider";
import { createOllamaProviders } from "../../src/infrastructure/ollama/createOllamaProviders";

afterEach(() => jest.restoreAllMocks());

test("routes query/document embeddings, summary, structured RAG and OCR only to the configured Ollama host", async () => {
  const config = { ...env, OLLAMA_BASE_URL: "http://local-model.test:11434", OLLAMA_CHAT_MODEL: "local-chat", OLLAMA_OCR_MODEL: "local-vision", OLLAMA_EMBEDDING_MODEL: "local-embed", OLLAMA_QUERY_PREFIX: "search_query: ", OLLAMA_DOCUMENT_PREFIX: "search_document: ", OCR_ENABLED: true, OLLAMA_CONTEXT_LENGTH: 12000, OCR_CONTEXT_LENGTH: 4096, OCR_NUM_THREADS: 6, OCR_GPU_LAYERS: "-1" };
  const calls = jest.spyOn(global, "fetch").mockImplementation(async (input, init) => {
    expect(String(input).startsWith(config.OLLAMA_BASE_URL)).toBe(true);
    expect(init?.headers).not.toHaveProperty("x-goog-api-key");
    const body = JSON.parse(String(init?.body));
    if (String(input).endsWith("/api/embed")) return { ok: true, json: async () => ({ embeddings: body.input.map(() => [1, 2]) }) } as Response;
    expect(body.think).toBe(false);
    expect(body.options.num_ctx).toBe(body.model === "local-vision" ? 4096 : 12000);
    if (body.model === "local-vision") {
      expect(body.options.num_thread).toBe(6);
      expect(body.options).not.toHaveProperty("num_gpu");
      expect(body.keep_alive).toBeGreaterThan(0);
    }
    return { ok: true, json: async () => ({ message: { content: body.format ? '{"status":"NO_CONTEXT"}' : "Kết quả" } }) } as Response;
  });
  const providers = createOllamaProviders(config);
  await expect(providers.embeddings.embedBatch(["câu hỏi", "đoạn tài liệu"])).resolves.toEqual([[1, 2], [1, 2]]);
  await expect(providers.documentEmbeddings.embedBatch(["nội dung"])).resolves.toEqual([[1, 2]]);
  await expect(providers.llm.complete({ systemPrompt: "s", userPrompt: "tóm tắt", timeoutMs: 1000 })).resolves.toBe("Kết quả");
  await expect(providers.llm.complete({ systemPrompt: "s", userPrompt: "hỏi đáp", timeoutMs: 1000, responseFormat: "json" })).resolves.toBe('{"status":"NO_CONTEXT"}');
  await expect(createOcrProvider(config)!.recognize({ content: Buffer.from("image"), mimeType: "image/png", source: "fixture" })).resolves.toBe("Kết quả");
  expect(calls).toHaveBeenCalledTimes(5);
  expect(calls.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).model)).toEqual(["local-embed", "local-embed", "local-chat", "local-chat", "local-vision"]);
  expect(JSON.parse(String(calls.mock.calls[0]![1]?.body))).toMatchObject({ input: ["search_query: câu hỏi", "search_query: đoạn tài liệu"], truncate: false });
  expect(JSON.parse(String(calls.mock.calls[1]![1]?.body))).toMatchObject({ input: ["search_document: nội dung"], truncate: false });
});

test("does not initialize OCR when disabled and never falls back to Gemini after a client error", async () => {
  const providers = createOllamaProviders(env);
  expect(createOcrProvider({ ...env, OCR_ENABLED: false, OCR_PROVIDER: "gemini", GEMINI_API_KEY: "" })).toBeUndefined();
  const calls = jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 404 } as Response);
  await expect(providers.llm.complete({ systemPrompt: "s", userPrompt: "u", timeoutMs: 1000 })).rejects.toThrow("rejected");
  expect(calls).toHaveBeenCalledTimes(1);
  expect(String(calls.mock.calls[0]![0])).toBe(new URL("/api/chat", env.OLLAMA_BASE_URL).href);
});
