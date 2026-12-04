import crypto from "crypto";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { DocumentSummaryGenerator } from "../../src/domain/processing/DocumentSummaryGenerator";
import { ProcessingService } from "../../src/domain/processing/ProcessingService";
import { DocumentSummaryService } from "../../src/domain/processing/DocumentSummaryService";
import type { AiSummaryResult, ProcessingRepository, SummaryRepository } from "../../src/domain/processing/types";

test("marks the indexed upload READY with a durable pending summary without calling the LLM", async () => {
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
  expect(storedSummary).toEqual(expect.objectContaining({ status: "PENDING" }));
  expect(summaryProvider.complete).not.toHaveBeenCalled();
  document.status = "READY";
  document.content_revision = 2;
  let acquired = false;
  const summaryRepository: SummaryRepository = {
    getStructuredDocument: repository.getStructuredDocument,
    claimSummary: async () => { if (acquired) return null; acquired = true; return { document, leaseId: "summary-lease" }; },
    renewSummaryLease: async () => true,
    completeSummary: async (_claim, result) => { storedSummary = result; return true; },
    listPendingSummaryIds: async () => storedSummary?.status === "PENDING" ? [document.id] : [],
    failExhaustedSummaries: async () => undefined,
  };
  let release!: (text: string) => void;
  let started!: () => void;
  const generating = new Promise<void>(resolve => { started = resolve; });
  summaryProvider.complete.mockImplementation(() => new Promise<string>(resolve => { release = resolve; started(); }));
  const worker = new DocumentSummaryService(summaryRepository, generator, { leaseMs: 60_000, maxRecoveries: 3 });
  await expect(worker.pendingDocumentIds()).resolves.toEqual([document.id]);
  const work = worker.process(document.id);
  await generating;
  try {
    expect(document.status).toBe("READY");
    expect(storedSummary?.status).toBe("PENDING");
  } finally { release("Tóm tắt tài liệu"); await work; }
  expect(storedSummary).toEqual(expect.objectContaining({ status: "READY", contentRevision: 2 }));
  await worker.process(document.id);
  expect(summaryProvider.complete).toHaveBeenCalledTimes(1);
  await expect(worker.pendingDocumentIds()).resolves.toEqual([]);
});
