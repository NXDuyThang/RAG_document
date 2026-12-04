import { readSummaryCandidates } from "../../src/domain/rag/summaryCandidates";
import type { SearchCandidate, SearchRepository } from "../../src/domain/search/types";
function fixture(count: number) {
  const chunks: SearchCandidate[] = Array.from({ length: count }, (_, index) => ({ key: `chunk-${index}`, document_id: "doc", chunk_index: index, match_type: "CHUNK", content: `Nội dung phần ${index}. ${"Nội dung quan trọng. ".repeat(5)}`, raw_score: 1 }));
  const read = jest.fn(async (_id: string, offset: number, limit: number) => chunks.slice(offset, offset + limit));
  return { repository: { readDocumentChunks: read } as unknown as SearchRepository, read, chunks };
}
test("long-document summaries include opening, middle and final regions within one candidate budget", async () => {
  const f = fixture(100);
  const selected = await readSummaryCandidates(f.repository, { id: "doc", title: "Demo", chunk_count: 100 }, 3, 12);
  expect(selected).toHaveLength(3);
  expect(selected.some((row) => row.chunk_index! < 4)).toBe(true);
  expect(selected.some((row) => row.chunk_index! > 45 && row.chunk_index! < 55)).toBe(true);
  expect(selected.some((row) => row.chunk_index! >= 96)).toBe(true);
  expect(f.read.mock.calls.reduce((sum, call) => sum + call[2], 0)).toBe(12);
});
test("legacy/short documents preserve the bounded original read path", async () => {
  const f = fixture(5);
  expect(await readSummaryCandidates(f.repository, { id: "doc", title: "Demo" }, 3, 12)).toHaveLength(3);
  expect(f.read).toHaveBeenCalledTimes(1); expect(f.read).toHaveBeenCalledWith("doc", 0, 12);
});
test("excludes foreign sources and duplicate text while preserving actual chunk provenance", async () => {
  const f = fixture(50); f.chunks[0]!.document_id = "secret";
  f.chunks[24]!.content = f.chunks[49]!.content;
  const selected = await readSummaryCandidates(f.repository, { id: "doc", title: "Demo", chunk_count: 50 }, 4, 12);
  expect(selected.every((row) => row.document_id === "doc")).toBe(true);
  expect(new Set(selected.map((row) => row.content)).size).toBe(selected.length);
  expect(selected.every((row) => f.chunks.includes(row))).toBe(true);
});
test("does not hide storage failures behind incomplete summaries", async () => {
  const f = fixture(50); f.read.mockRejectedValue(new Error("unavailable"));
  await expect(readSummaryCandidates(f.repository, { id: "doc", title: "Demo", chunk_count: 50 }, 3, 12)).rejects.toThrow("unavailable");
});
