import { SearchService, createExcerpt } from "../../src/domain/search/SearchService";
import { countLiteralOccurrences, identifierTerms, keywordTextQuery, literalQueryTerms } from "../../src/domain/search/queryTerms";
import type { SearchCandidate, SearchDocument, SearchInput, SearchRepository } from "../../src/domain/search/types";
import type { UserRecord } from "../../src/domain/auth/types";

const user = { id: "64a000000000000000000001", role: "USER", status: "ACTIVE" } as UserRecord;
const input: SearchInput = { query: "quy trình tuyển dụng", mode: "KEYWORD", page: 1, limit: 20 };
const documents: SearchDocument[] = [
  { id: "64c000000000000000000001", document_code: "QT.01", title: "Quy trình nhân sự", version: "1" },
  { id: "64c000000000000000000002", title: "Sổ tay" },
];
const keyword: SearchCandidate[] = [
  { key: "chunk-a", match_type: "CHUNK", chunk_index: 0, document_id: documents[0]!.id, content: "Quy trình tuyển dụng và tiếp nhận hồ sơ.", page_number: 3, source_location: "page:3", heading_path: ["5 Tuyển dụng", "5.2.2 Tổng hợp nhu cầu"], section_number: "5.2.2", section_title: "Tổng hợp nhu cầu", element_ids: ["h-522", "p-1"], content_type: "mixed", token_count: 8, document_version: "1", content_revision: 2, raw_score: 8 },
  { key: "chunk-b", match_type: "CHUNK", chunk_index: 2, document_id: documents[1]!.id, content: "Nội dung tuyển dụng.", page_number: 1, raw_score: 4 },
];
const vector: SearchCandidate[] = [
  { key: "chunk-b", match_type: "CHUNK", chunk_index: 2, document_id: documents[1]!.id, content: "Nội dung tuyển dụng.", page_number: 1, raw_score: 0.9 },
  { key: "chunk-a", match_type: "CHUNK", chunk_index: 0, document_id: documents[0]!.id, content: "Quy trình tuyển dụng và tiếp nhận hồ sơ.", page_number: 3, source_location: "page:3", raw_score: 0.8 },
];

function fixture(authorized = documents) {
  const repository: SearchRepository = {
    ensureIndexes: async () => undefined,
    findAuthorizedDocuments: jest.fn(async () => authorized),
    keywordCandidates: jest.fn(async () => keyword),
    vectorCandidates: jest.fn(async () => vector),
    countIdentifierOccurrences: jest.fn(async () => 0),
  };
  const embeddings = { embedBatch: jest.fn(async () => [[1, 2, 3]]) };
  const service = new SearchService(repository, embeddings, { keywordCandidates: 30, vectorCandidates: 30, rrfK: 60, dimensions: 3, embeddingModel: "test-model" });
  return { service, repository, embeddings };
}

test("keyword search returns ranked matches with provenance", async () => {
  const { service, repository, embeddings } = fixture();
  const result = await service.search(input, user);
  expect(result.total).toBe(2);
  expect(result.totalDocuments).toBe(2);
  expect(result.results[0]).toMatchObject({ match_type: "CHUNK", chunk_id: "chunk-a", chunk_index: 0, document_id: documents[0]!.id, document_code: "QT.01", page_number: 3, source_location: "page:3", heading_path: ["5 Tuyển dụng", "5.2.2 Tổng hợp nhu cầu"], section_number: "5.2.2", section_title: "Tổng hợp nhu cầu", element_ids: ["h-522", "p-1"], content_type: "mixed", token_count: 8, document_version: "1", content_revision: 2, score: 8 });
  expect(repository.keywordCandidates).toHaveBeenCalledWith(input.query, documents.map((item) => item.id), 30);
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test("semantic search embeds once and preserves vector ranking", async () => {
  const { service, repository, embeddings } = fixture();
  const result = await service.search({ ...input, mode: "SEMANTIC" }, user);
  expect(embeddings.embedBatch).toHaveBeenCalledWith([input.query]);
  expect(repository.vectorCandidates).toHaveBeenCalledWith([1, 2, 3], documents.map((item) => item.id), 30, "test-model");
  expect(result.results.map((item) => item.document_id)).toEqual([documents[1]!.id, documents[0]!.id]);
});

test("hybrid search applies RRF, merges duplicate chunks and uses stable tie-breaks", async () => {
  const { service } = fixture();
  const result = await service.search({ ...input, mode: "HYBRID" }, user);
  expect(result.results.map((item) => item.document_id)).toEqual([documents[0]!.id, documents[1]!.id]);
  expect(result.results[0]!.score).toBeCloseTo(1 / 61 + 1 / 62);
});

test("empty authorized set does not retrieve candidates or call embeddings", async () => {
  const { service, repository, embeddings } = fixture([]);
  await expect(service.search({ ...input, mode: "HYBRID" }, user)).resolves.toEqual({ results: [], total: 0, totalDocuments: 0, totalOccurrences: 0 });
  expect(repository.keywordCandidates).not.toHaveBeenCalled();
  expect(repository.vectorCandidates).not.toHaveBeenCalled();
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test.each([{ vectors: [[1, 2]] }, { vectors: [[1, Number.NaN, 3]] }, { vectors: [] as number[][] }])("semantic search rejects invalid embeddings", async ({ vectors }) => {
  const { service, embeddings } = fixture();
  embeddings.embedBatch.mockResolvedValue(vectors);
  await expect(service.search({ ...input, mode: "SEMANTIC" }, user)).rejects.toMatchObject({ statusCode: 503, code: "DEPENDENCY_UNAVAILABLE" });
});

test("returns multiple matching chunks from the same document before pagination", async () => {
  const { service, repository } = fixture();
  (repository.keywordCandidates as jest.Mock).mockResolvedValue([keyword[0], { ...keyword[0]!, key: "chunk-a2", raw_score: 7 }, keyword[1]]);
  const result = await service.search({ ...input, limit: 1, page: 2 }, user);
  expect(result.total).toBe(3);
  expect(result.totalDocuments).toBe(2);
  expect(result.results).toHaveLength(1);
  expect(result.results[0]!.document_id).toBe(documents[0]!.id);
  expect(result.results[0]!.score).toBe(7);
});

test("metadata matches are identified without inventing a chunk id", async () => {
  const { service, repository } = fixture();
  (repository.keywordCandidates as jest.Mock).mockResolvedValue([{ key: `metadata:${documents[0]!.id}`, match_type: "METADATA", document_id: documents[0]!.id, content: documents[0]!.title, raw_score: 9 }]);
  const result = await service.search(input, user);
  expect(result.results[0]).toMatchObject({ match_type: "METADATA", chunk_id: null, chunk_index: null, occurrence_count: 0, element_ids: [], heading_path: [] });
});

test("counts repeated document codes without turning each occurrence into a result", () => {
  const content = "D22KTPM01 được dùng. D22KTPM01 thay thế D22KTPM02.";
  expect(identifierTerms("D22 D22KTPM01")).toEqual(["D22", "D22KTPM01"]);
  expect(countLiteralOccurrences(content, "D22KTPM01")).toBe(2);
  expect(countLiteralOccurrences(content, "D22")).toBe(3);
  expect(countLiteralOccurrences(content, "D22 D22KTPM01")).toBe(3);
});

test("quoted keywords are exact while unquoted keywords remain relative", () => {
  expect(keywordTextQuery('"Sông Đà"')).toBe('"Sông Đà"');
  expect(keywordTextQuery("Sông Đà")).toBe("Sông Đà");
  expect(literalQueryTerms('"Sông Đà"')).toEqual(["Sông Đà"]);
  expect(literalQueryTerms("Sông Đà")).toEqual(["Sông", "Đà"]);
  expect(countLiteralOccurrences("Sông Hồng và một con sông khác.", '"Sông Đà"')).toBe(0);
  expect(countLiteralOccurrences("Sông Hồng và một con sông khác.", "Sông Đà")).toBe(2);
  expect(countLiteralOccurrences("Nhà máy thủy điện Sông Đà.", '"Sông Đà"')).toBe(1);
});

test.each(["SEMANTIC", "HYBRID"] as const)("quoted query forces exact literal retrieval even in %s mode", async (mode) => {
  const { service, repository, embeddings } = fixture();
  await service.search({ ...input, query: '"Sông Đà"', mode }, user);
  expect(repository.keywordCandidates).toHaveBeenCalledWith('"Sông Đà"', documents.map((item) => item.id), 30);
  expect(repository.vectorCandidates).not.toHaveBeenCalled();
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test("reports the authorized global occurrence count even when candidate K returns fewer chunks", async () => {
  const { service, repository } = fixture();
  (repository.keywordCandidates as jest.Mock).mockResolvedValue([{ ...keyword[0], content: "D22KTPM01 xuất hiện." }]);
  (repository.countIdentifierOccurrences as jest.Mock).mockResolvedValue(56);
  const result = await service.search({ ...input, query: "D22" }, user);
  expect(result.results).toHaveLength(1);
  expect(result.totalOccurrences).toBe(56);
  expect(repository.countIdentifierOccurrences).toHaveBeenCalledWith("D22", documents.map((document) => document.id));
});

test("excerpt is bounded, cleaned and centered near a matching Vietnamese term", () => {
  const excerpt = createExcerpt(`${"mở đầu ".repeat(80)}tuyển dụng ${"kết thúc ".repeat(80)}`, "tuyển dụng", 100);
  expect(excerpt.length).toBeLessThanOrEqual(102);
  expect(excerpt).toContain("tuyển dụng");
  expect(excerpt).not.toContain("\u0000");
  expect(excerpt).not.toMatch(/^…?ở/u);
  expect(excerpt).not.toMatch(/kế…$/u);
});

test("excerpt prefers a complete sentence around the matching term", () => {
  const excerpt = createExcerpt("Câu mở đầu không liên quan. Đây là câu chứa dịch vụ công cần tìm. Câu kết thúc không liên quan.", "dịch vụ", 80);
  expect(excerpt).toBe("…Đây là câu chứa dịch vụ công cần tìm.…");
});

test("excerpt never cuts a word when a matching sentence exceeds the limit", () => {
  const excerpt = createExcerpt(`${"phần đầu ".repeat(30)}dịch vụ công quốc gia ${"phần cuối ".repeat(30)}`, "dịch vụ", 90);
  expect(excerpt).toContain("dịch vụ công quốc gia");
  expect(excerpt).toMatch(/^…[\p{L}\p{N}]/u);
  expect(excerpt).toMatch(/[\p{L}\p{N}]…$/u);
  expect(excerpt.slice(1, -1).split(/\s+/u).every((word) => !["hần", "phầ"].includes(word))).toBe(true);
});

test("excerpt recognizes list boundaries joined by extracted text", () => {
  const content = "a) Nội dung phần trước rất dài và không liên quan;b) Xây dựng và quản trị kỹ thuật Cổng Dịch vụ công quốc gia;c) Nội dung phần sau.";
  expect(createExcerpt(content, "quản trị kỹ thuật", 100)).toBe("…b) Xây dựng và quản trị kỹ thuật Cổng Dịch vụ công quốc gia;…");
});

test("excerpt skips a leading list number when no literal query term exists", () => {
  expect(createExcerpt("7. Nội dung có nghĩa của mục này. Phần tiếp theo không liên quan và đủ dài để bị lược bỏ.", "không-khớp", 50)).toBe("…Nội dung có nghĩa của mục này.…");
});
