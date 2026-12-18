import { EmbeddingInputTooLongError, OllamaEmbeddingProvider } from "../../src/infrastructure/ollama/EmbeddingProvider";

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
afterEach(() => jest.restoreAllMocks());
test("classifies context overflow without retrying or truncating the original source", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(400, { error: "the input length exceeds the context length" }));
  await expect(new OllamaEmbeddingProvider("http://127.0.0.1:11434", "model", 1000, 3).embedBatch(["source"])).rejects.toBeInstanceOf(EmbeddingInputTooLongError);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const sent = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body));
  expect(sent).toMatchObject({ input: ["source"], truncate: false });
});
test("retries retryable Ollama failures and preserves batch order", async () => { const fetchMock = jest.spyOn(global, "fetch").mockResolvedValueOnce(response(500, {})).mockResolvedValueOnce(response(200, { embeddings: [[1, 2], [3, 4]] })); const result = await new OllamaEmbeddingProvider("http://127.0.0.1:11434", "model", 1000, 2).embedBatch(["a", "b"]); expect(result).toEqual([[1, 2], [3, 4]]); expect(fetchMock).toHaveBeenCalledTimes(2); });
test("does not retry invalid 4xx responses", async () => { const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(400, {})); await expect(new OllamaEmbeddingProvider("http://127.0.0.1:11434", "model", 1000, 3).embedBatch(["a"])).rejects.toThrow(); expect(fetchMock).toHaveBeenCalledTimes(1); });
test("fails after connection retries are exhausted", async () => { const fetchMock = jest.spyOn(global, "fetch").mockRejectedValue(new Error("connection reset")); await expect(new OllamaEmbeddingProvider("http://127.0.0.1:11434", "model", 10, 2).embedBatch(["a"])).rejects.toThrow("connection reset"); expect(fetchMock).toHaveBeenCalledTimes(2); });
test("aborts an Ollama request after the configured timeout", async () => { const fetchMock = jest.spyOn(global, "fetch").mockImplementation(async (_input, init) => new Promise<Response>((_resolve, reject) => { init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))); })); await expect(new OllamaEmbeddingProvider("http://127.0.0.1:11434", "model", 5, 1).embedBatch(["a"])).rejects.toThrow("aborted"); expect(fetchMock).toHaveBeenCalledTimes(1); });
