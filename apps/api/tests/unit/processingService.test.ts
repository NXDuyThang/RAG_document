import crypto from "crypto";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { DocumentSummaryGenerator } from "../../src/domain/processing/DocumentSummaryGenerator";
import { ProcessingService } from "../../src/domain/processing/ProcessingService";
import type { ChunkRecord, ProcessingClaim, ProcessingRepository } from "../../src/domain/processing/types";

function fixture(vectors: readonly (readonly number[])[]) { const content = Buffer.from("source"); const document = { id: "64c000000000000000000001", storage_key: "key", checksum_sha256: crypto.createHash("sha256").update(content).digest("hex"), processing_attempts: 0, version: "2", file_type: "PDF" } as DocumentRecord; let claimed = false; const structured_document = { documentId: document.id, type: "structured_document" as const, parserVersion: "test", revision: 0, pages: [{ pageNumber: 1, width: 800, height: 1000, elements: [{ id: "p1", type: "paragraph" as const, order: 1, text: "Một hai ba bốn" }] }] }; const repository: ProcessingRepository & { chunks: ChunkRecord[]; completed: boolean; fingerprint?: string; error?: { code: string; message: string } } = { chunks: [], completed: false, ensureIndexes: async () => undefined, claim: async (_id, lease) => { if (claimed) return null; claimed = true; document.processing_attempts += 1; return { document, lease_id: lease, attempt: document.processing_attempts }; }, saveExtraction: async () => undefined, saveNormalizedContent: jest.fn(async () => undefined), getStructuredDocument: jest.fn(async () => structured_document), requestContentReindex: jest.fn(), updateStructuredDocument: jest.fn(), replaceChunks: async (_claim, chunks) => { repository.chunks = chunks; }, complete: async (_claim, _count, _model, fingerprint) => { repository.completed = true; repository.fingerprint = fingerprint; return true; }, fail: async (_claim, error) => { repository.error = error; repository.chunks = []; return true; }, markStale: async () => 0, listPendingIds: async () => [], getRawText: async () => null }; const service = new ProcessingService(repository, { read: async () => content } as never, { extract: async () => ({ raw_text: "Một hai ba bốn", blocks: [{ content: "Một hai ba bốn", page_from: 1, page_to: 1 }], structured_document }) }, { embedBatch: async () => vectors }, { chunkSize: 10, overlap: 2, dimensions: 3, model: "test-model", leaseMs: 60_000 }); return { service, repository, document }; }
test("stores valid derived chunks with provenance/version and commits READY exactly once", async () => { const { service, repository } = fixture([[1, 2, 3]]); await service.process("64c000000000000000000001"); await service.process("64c000000000000000000001"); expect(repository.completed).toBe(true); expect(repository.fingerprint).toMatch(/^[a-f0-9]{64}$/); expect(repository.chunks).toHaveLength(1); expect(repository.chunks[0]).toEqual(expect.objectContaining({ chunk_index: 0, page_from: 1, processing_attempt: 1, embedding_model: "test-model", element_ids: ["p1"], content_type: "paragraph", token_count: 4, document_version: "2", content_revision: 0 })); });
test("re-indexes from canonical document_contents without reading or extracting the original file", async () => { const { service, repository, document } = fixture([[1, 2, 3]]); document.processing_source = "CONTENT"; const storageRead = jest.spyOn((service as never as { storage: { read: () => Promise<Buffer> } }).storage, "read"); await service.process(document.id); expect(repository.getStructuredDocument).toHaveBeenCalledWith(document.id); expect(repository.saveNormalizedContent).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ documentId: document.id }), expect.stringMatching(/^[a-f0-9]{64}$/)); expect(storageRead).not.toHaveBeenCalled(); expect(repository.chunks[0]).toMatchObject({ element_ids: ["p1"], content_revision: 0 }); });
test("force-normalizes retained raw table rows during content reindex", async () => {
  const { service, repository, document } = fixture([[1, 2, 3]]);
  document.processing_source = "CONTENT";
  const staleTable = {
    documentId: document.id, type: "structured_document", parserVersion: "old", revision: 0,
    pages: [{ pageNumber: 1, width: 800, height: 1000, elements: [{
      id: "table-1", type: "table", order: 1,
      rows: [["Stt", "Mã SV", "Họ tên", "Lớp"], ["55", "2224801030404 Nguyê", "̃n Văn Cươ\ǹng", "D22KTPM01"]],
      headers: [{ column: 0, text: "Stt" }, { column: 1, text: "Mã SV" }, { column: 2, text: "Họ tên" }, { column: 3, text: "Lớp" }],
      normalized_rows: [{ id: "table-1-r1", type: "data", page: 1, source_element_id: "table-1", source_row_index: 1, raw_cells: [], normalization_status: "normalized", cells: [{ column: 2, text: "stale", rowspan: 1, colspan: 1 }] }],
      source_element_ids: ["table-1"],
    }] }],
  };
  (repository.getStructuredDocument as jest.Mock).mockResolvedValue(staleTable);
  await service.process(document.id);
  const saved = (repository.saveNormalizedContent as jest.Mock).mock.calls[0]?.[1];
  const name = saved.pages[0].elements[0].normalized_rows[0].cells.find((cell: { column: number }) => cell.column === 2)?.text;
  expect(name).toBe("Nguyễn Văn Cường");
});
test.each([[[[1, 2]], "EMBEDDING_INVALID"], [[[1, Number.NaN, 3]], "EMBEDDING_INVALID"], [[], "EMBEDDING_COUNT_INVALID"]])("rejects invalid embeddings and removes partial chunks", async (vectors, code) => { const { service, repository } = fixture(vectors as number[][]); await service.process("64c000000000000000000001"); expect(repository.completed).toBe(false); expect(repository.error?.code).toBe(code); expect(repository.chunks).toEqual([]); });
test("recovers expired leases and returns only pending document ids", async () => { const { service, repository } = fixture([[1, 2, 3]]); repository.markStale = jest.fn(async () => 2); repository.listPendingIds = jest.fn(async () => ["pending-1", "pending-2"]); await service.recoverOnStartup(); await expect(service.pendingDocumentIds()).resolves.toEqual(["pending-1", "pending-2"]); expect(repository.markStale).toHaveBeenCalledWith(expect.any(Date)); });
test("does not queue summary backfill when AI summary is disabled", async () => { const { service, repository } = fixture([[1, 2, 3]]); repository.requestMissingSummaryReindexes = jest.fn(async () => ["old-document"]); await expect(service.prepareMissingSummaries()).resolves.toEqual([]); expect(repository.requestMissingSummaryReindexes).not.toHaveBeenCalled(); });
test("queues summary backfill when AI summary is enabled", async () => {
  const { service, repository } = fixture([[1, 2, 3]]);
  repository.requestMissingSummaryReindexes = jest.fn(async () => ["old-document"]);
  (service as unknown as { summaryGenerator: DocumentSummaryGenerator }).summaryGenerator = new DocumentSummaryGenerator(undefined, { enabled: true, model: "test", timeoutMs: 1_000, maxInputChars: 1_000, maxOutputChars: 500 });
  await expect(service.prepareMissingSummaries()).resolves.toEqual(["old-document"]);
  expect(repository.requestMissingSummaryReindexes).toHaveBeenCalledTimes(1);
});
