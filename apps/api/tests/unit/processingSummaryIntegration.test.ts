import crypto from "crypto";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { DocumentSummaryGenerator } from "../../src/domain/processing/DocumentSummaryGenerator";
import { ProcessingService } from "../../src/domain/processing/ProcessingService";
import type { AiSummaryResult, ProcessingRepository } from "../../src/domain/processing/types";

test("stores the AI summary generated from canonical content before marking upload READY", async () => {
  const content = Buffer.from("source");
  const document = { id: "64c000000000000000000001", title: "Quy trình", storage_key: "key", checksum_sha256: crypto.createHash("sha256").update(content).digest("hex"), processing_attempts: 1, file_type: "PDF" } as DocumentRecord;
  const structured = { documentId: document.id, type: "structured_document" as const, parserVersion: "test", revision: 2, pages: [{ pageNumber: 1, width: 100, height: 100, elements: [{ id: "p1", type: "paragraph" as const, order: 1, text: "Nội dung canonical cần tóm tắt" }] }] };
  let storedSummary: AiSummaryResult | undefined;
  const repository: ProcessingRepository = {
    ensureIndexes: async () => undefined,
    claim: async (_id, leaseId) => ({ document, lease_id: leaseId, attempt: 1 }),
    saveExtraction: async () => undefined, saveNormalizedContent: async () => undefined, replaceChunks: async () => undefined,
    complete: async (_claim, _count, _model, _fingerprint, _revision, summary) => { storedSummary = summary; return true; },
    fail: async () => true, markStale: async () => 0, listPendingIds: async () => [], getRawText: async () => null, getStructuredDocument: async () => structured,
    requestContentReindex: async () => "REQUESTED", updateStructuredDocument: async () => "UPDATED",
  };
  const summaryProvider = { complete: jest.fn(async () => "Tóm tắt tài liệu") };
  const generator = new DocumentSummaryGenerator(summaryProvider, { enabled: true, model: "chat-model", timeoutMs: 1000, maxInputChars: 1000, maxOutputChars: 100 });
  const service = new ProcessingService(repository, { read: async () => content } as never, { extract: async () => ({ raw_text: "Nội dung canonical cần tóm tắt", blocks: [], structured_document: structured }) }, { embedBatch: async () => [[1, 2, 3]] }, { chunkSize: 100, overlap: 10, dimensions: 3, model: "embed-model", leaseMs: 60_000 }, undefined, undefined, generator);
  await service.process(document.id);
  expect(storedSummary).toEqual(expect.objectContaining({ status: "READY", text: "Tóm tắt tài liệu", model: "chat-model", contentRevision: 2 }));
  expect(summaryProvider.complete).toHaveBeenCalledWith(expect.objectContaining({ userPrompt: expect.stringContaining("Nội dung canonical cần tóm tắt") }));
});
