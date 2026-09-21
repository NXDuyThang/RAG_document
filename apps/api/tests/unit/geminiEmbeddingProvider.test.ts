import { GeminiEmbeddingProvider } from "../../src/infrastructure/gemini/GeminiEmbeddingProvider";

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

afterEach(() => jest.restoreAllMocks());

it("sends document and query task types with fixed dimensions without exposing the API key in URL", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { embeddings: [{ values: [1, 2] }, { values: [3, 4] }] }));
  const provider = new GeminiEmbeddingProvider("https://generativelanguage.googleapis.com/v1beta/", "secret-key", "gemini-embedding-001", 2, 1000, "RETRIEVAL_DOCUMENT");
  await expect(provider.embedBatch(["first", "second"])).resolves.toEqual([[1, 2], [3, 4]]);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(String(url)).toContain("gemini-embedding-001:batchEmbedContents");
  expect(String(url)).not.toContain("secret-key");
  expect(init?.headers).toEqual(expect.objectContaining({ "x-goog-api-key": "secret-key" }));
  const body = JSON.parse(String(init?.body));
  expect(body.requests).toHaveLength(2);
  expect(body.requests[0]).toEqual(expect.objectContaining({ taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: 2 }));
  fetchMock.mockClear();
  fetchMock.mockResolvedValue(response(200, { embeddings: [{ values: [1, 2] }] }));
  await new GeminiEmbeddingProvider("https://generativelanguage.googleapis.com/v1beta/", "secret-key", "gemini-embedding-001", 2, 1000, "RETRIEVAL_QUERY").embedBatch(["question"]);
  expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)).requests[0].taskType).toBe("RETRIEVAL_QUERY");
});

it("rejects wrong vector dimensions and does not retry non-retryable responses", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { embeddings: [{ values: [1] }] }));
  const provider = new GeminiEmbeddingProvider("https://example.test/v1beta/", "key", "model", 2, 1000, "RETRIEVAL_QUERY");
  await expect(provider.embedBatch(["question"])).rejects.toThrow("invalid embeddings");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockResolvedValue(response(400, {}));
  await expect(provider.embedBatch(["question"])).rejects.toThrow("rejected embedding");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("retries retryable failures and returns empty batch without network request", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValueOnce(response(429, {})).mockResolvedValueOnce(response(200, { embeddings: [{ values: [1, 2] }] }));
  const provider = new GeminiEmbeddingProvider("https://example.test/v1beta/", "key", "model", 2, 1000, "RETRIEVAL_QUERY", 2);
  await expect(provider.embedBatch([])).resolves.toEqual([]);
  await expect(provider.embedBatch(["question"])).resolves.toEqual([[1, 2]]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
