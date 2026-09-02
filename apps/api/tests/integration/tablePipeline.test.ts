import crypto from "crypto";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { ProcessingService } from "../../src/domain/processing/ProcessingService";
import type { ChunkRecord, ProcessingRepository, StructuredDocument } from "../../src/domain/processing/types";

test("normalizes an extracted table before document_contents and produces one indexed chunk per data row", async () => {
  const content = Buffer.from("pdf fixture");
  const document = {
    id: "64c000000000000000000001", storage_key: "source.pdf", checksum_sha256: crypto.createHash("sha256").update(content).digest("hex"),
    processing_attempts: 0, status: "PENDING", version: "1",
  } as DocumentRecord;
  const extracted: StructuredDocument = {
    documentId: document.id, type: "structured_document", parserVersion: "test", pages: [{
      pageNumber: 1, width: 800, height: 1000, elements: [{
        id: "p1-camelot-0", type: "table", order: 1,
        rows: [["Stt", "Mã SV", "Họ tên", "Lớp"], ["Lớp: ĐH Kỹ thuật Phần mềm (D22KTPM01)", "", "", ""], ["1", "2224801030009 Nguyễn Vinh Quang", "", "D22KTPM01"], ["2", "2224801030010", "Nguyễn Văn Cường", "D22KTPM01"]],
      }],
    }],
  };
  let saved: StructuredDocument | undefined;
  let savedRaw: StructuredDocument | undefined;
  let chunks: ChunkRecord[] = [];
  let failed: { code: string; message: string } | undefined;
  const repository: ProcessingRepository = {
    ensureIndexes: async () => undefined,
    claim: async (_id, leaseId) => ({ document: { ...document, processing_attempts: 1 }, lease_id: leaseId, attempt: 1 }),
    saveExtraction: async (_claim, _raw, _checksum, structuredDocument, _hash, rawStructuredDocument) => { saved = structuredDocument; savedRaw = rawStructuredDocument; },
    saveNormalizedContent: async (_claim, structuredDocument) => { saved = structuredDocument; },
    replaceChunks: async (_claim, records) => { chunks = records; },
    complete: async () => true,
    fail: async (_claim, error) => { failed = error; return true; },
    markStale: async () => 0,
    listPendingIds: async () => [],
    getRawText: async () => null,
    getStructuredDocument: async () => null,
    requestContentReindex: async () => "NOT_FOUND",
    updateStructuredDocument: async () => "NOT_FOUND",
  };
  const service = new ProcessingService(
    repository,
    { read: async () => content } as never,
    { extract: async () => ({ raw_text: "raw table", blocks: [], structured_document: extracted }) },
    { embedBatch: async (texts: readonly string[]) => texts.map(() => [0.1, 0.2, 0.3]) },
    { chunkSize: 700, overlap: 100, dimensions: 3, model: "test", leaseMs: 60_000 },
  );

  await service.process(document.id);

  expect(failed).toBeUndefined();
  expect(savedRaw?.pages[0]?.elements[0]).toMatchObject({ id: "p1-camelot-0" });
  expect(saved?.pages[0]?.elements[0]).toMatchObject({ id: "table-1", normalization_status: "normalized", page_from: 1, page_to: 1 });
  expect(saved?.pages[0]?.elements[0]?.normalized_rows?.[0]).toMatchObject({ type: "group_header", cells: [{ colspan: 4 }] });
  expect(chunks).toHaveLength(2);
  expect(chunks[0]).toMatchObject({ content_type: "table_row", table_id: "table-1", source_row_ids: ["table-1-r1"], element_ids: ["p1-camelot-0"], row_from: 1, row_to: 1 });
  expect(chunks[0]?.content).toContain("Mã SV: 2224801030009.");
  expect(chunks[0]?.content).toContain("Họ tên: Nguyễn Vinh Quang.");
  expect(chunks[1]?.content).toContain("Họ tên: Nguyễn Văn Cường.");
});
