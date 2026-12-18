import crypto from "crypto";
import { embedTextChunks } from "../../src/domain/processing/EmbeddingChunker";
import { EmbeddingInputTooLongError } from "../../src/infrastructure/ollama/EmbeddingProvider";
import { chunkBlocks } from "../../src/domain/processing/Chunker";

const draft = (text: string) => chunkBlocks([{ content: text, page_from: 1, element_ids: ["source-1"] }], 1000, 0)[0]!;
test("splits oversized Unicode/no-space text without losing characters, metadata or vector association", async () => {
  const text = "Một câu ngắn. " + "漢字🙂".repeat(90) + " KẾT THÚC.";
  const cache = new Map<string, readonly number[]>(), heartbeat = jest.fn(async () => undefined);
  const provider = { embedBatch: jest.fn(async (texts: readonly string[]) => {
    if (texts.some(value => Array.from(value).length > 80)) throw new EmbeddingInputTooLongError();
    return texts.map(value => [value.length, 2, 3]);
  }) };
  const chunks = await embedTextChunks([draft(text)], provider, cache, 3, heartbeat);
  expect(chunks.length).toBeGreaterThan(1); expect(chunks.map(c => c.content).join("")).toBe(text);
  for (const chunk of chunks) {
    expect(Array.from(chunk.content).length).toBeLessThanOrEqual(80);
    expect(chunk.content).not.toContain("\ufffd"); expect(chunk.element_ids).toEqual(["source-1"]);
    expect(chunk.content_hash).toBe(crypto.createHash("sha256").update(chunk.content).digest("hex"));
    expect(cache.get(chunk.content_hash)).toEqual([chunk.content.length, 2, 3]);
  }
  expect(heartbeat).toHaveBeenCalled();
});
test("isolates the rejected member of a mixed batch and reuses cached/duplicate inputs", async () => {
  const short = draft("short"), long = draft("x".repeat(300)), cache = new Map<string, readonly number[]>();
  cache.set(short.content_hash, [1, 2, 3]);
  const provider = { embedBatch: jest.fn(async (texts: readonly string[]) => {
    if (texts.some(text => text.length > 100)) throw new EmbeddingInputTooLongError();
    return texts.map(() => [1, 2, 3]);
  }) };
  const chunks = await embedTextChunks([short, long, { ...long }], provider, cache, 3, async () => undefined);
  expect(chunks[0]).toBe(short); expect(chunks.map(c => c.content).join("")).toBe("short" + long.content.repeat(2));
  expect(provider.embedBatch.mock.calls.flatMap(call => call[0])).not.toContain("short");
});
test("unavailable provider does not trigger content splitting or leak its error text", async () => {
  const provider = { embedBatch: jest.fn(async () => { throw new Error("secret content / credential"); }) };
  await expect(embedTextChunks([draft("text")], provider, new Map(), 3, async () => undefined)).rejects.toMatchObject({ code: "EMBEDDING_PROVIDER_FAILED" });
  expect(provider.embedBatch).toHaveBeenCalledTimes(1);
});
test("unsatisfiable context stops at a code point rather than looping forever", async () => {
  const provider = { embedBatch: jest.fn(async () => { throw new EmbeddingInputTooLongError(); }) };
  await expect(embedTextChunks([draft("a")], provider, new Map(), 3, async () => undefined)).rejects.toMatchObject({ code: "EMBEDDING_INPUT_TOO_LONG" });
  expect(provider.embedBatch).toHaveBeenCalledTimes(1);
});
test("lease loss aborts before sending any new source text to the provider", async () => {
  const provider = { embedBatch: jest.fn() };
  await expect(embedTextChunks([draft("text")], provider, new Map(), 3, async () => { throw new Error("LEASE_LOST"); })).rejects.toThrow("LEASE_LOST");
  expect(provider.embedBatch).not.toHaveBeenCalled();
});
test.each([{ vectors: [] }, { vectors: [[1, 2]] }, { vectors: [[NaN, 2, 3]] }])("invalid vector response never enters the checkpoint cache", async ({ vectors }) => {
  const cache = new Map<string, readonly number[]>();
  await expect(embedTextChunks([draft("text")], { embedBatch: async () => vectors }, cache, 3, async () => undefined)).rejects.toHaveProperty("code", vectors.length ? "EMBEDDING_INVALID" : "EMBEDDING_COUNT_INVALID");
  expect(cache.size).toBe(0);
});
