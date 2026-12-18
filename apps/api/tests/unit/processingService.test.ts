import crypto from "crypto";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { DocumentSummaryGenerator } from "../../src/domain/processing/DocumentSummaryGenerator";
import { ProcessingService } from "../../src/domain/processing/ProcessingService";
import { DefaultTextExtractor } from "../../src/domain/processing/TextExtractor";
import { EmbeddingInputTooLongError } from "../../src/infrastructure/ollama/EmbeddingProvider";
import type { ChunkRecord, ProcessingClaim, ProcessingRepository } from "../../src/domain/processing/types";

test("TXT context overflow is rechunked with complete content, ordered indices and recoverable checkpoints", async () => {
  const { service, repository, document } = fixture([[1, 2, 3]]);
  const text = "漢字🙂".repeat(80), content = Buffer.from(text);
  Object.assign(document, { file_type: "TXT", checksum_sha256: crypto.createHash("sha256").update(content).digest("hex") });
  const internals = service as unknown as { storage: { read: () => Promise<Buffer> }; extractor: DefaultTextExtractor; embeddings: { embedBatch: (texts: readonly string[]) => Promise<number[][]> } };
  internals.storage.read = async () => content; internals.extractor = new DefaultTextExtractor();
  internals.embeddings.embedBatch = async texts => { if (texts.some(t => Array.from(t).length > 50)) throw new EmbeddingInputTooLongError(); return texts.map(() => [1, 2, 3]); };
  repository.saveChunkBatch = jest.fn(async (_claim, chunks) => { repository.chunks.push(...chunks); });
  repository.finishChunkBatches = jest.fn(async () => undefined);
  await service.process(document.id);
  expect(repository.error).toBeUndefined(); expect(repository.completed).toBe(true);
  expect(repository.chunks.length).toBeGreaterThan(1);
  expect(repository.chunks.map(c => c.content).join("")).toBe(text);
  expect(repository.chunks.map(c => c.chunk_index)).toEqual(repository.chunks.map((_c, index) => index));
  expect(repository.finishChunkBatches).toHaveBeenCalledWith(expect.anything(), repository.chunks.length);
});

test.each(["TXT", "MD"] as const)("processes %s with the real text extractor and indexes canonical content", async file_type => {
  const { service, repository, document } = fixture([[1, 2, 3]]);
  const content = Buffer.from("Nội dung tài liệu nội bộ.");
  Object.assign(document, { file_type, checksum_sha256: crypto.createHash("sha256").update(content).digest("hex") });
  const internals = service as unknown as { storage: { read: () => Promise<Buffer> }; extractor: DefaultTextExtractor };
  internals.storage.read = async () => content; internals.extractor = new DefaultTextExtractor();
  repository.saveExtraction = jest.fn(async () => undefined);
  await service.process(document.id);
  expect(repository.completed).toBe(true); expect(repository.error).toBeUndefined();
  expect(repository.chunks.map(chunk => chunk.content).join(" ")).toContain("Nội dung tài liệu nội bộ");
  expect(repository.saveExtraction).toHaveBeenCalled();
});

test("renews the worker lease during a long extraction without an authenticated request", async () => {
  jest.useFakeTimers();
  const { service, repository, document } = fixture([[1, 2, 3]]);
  const internals = service as unknown as { config: { leaseMs: number }; extractor: { extract: (...args: unknown[]) => Promise<unknown> } };
  internals.config.leaseMs = 90;
  repository.renewLease = jest.fn(async () => true);
  const extract = internals.extractor.extract.bind(internals.extractor);
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  internals.extractor.extract = async (...args) => { await blocked; return extract(...args); };
  try {
    const processing = service.process(document.id);
    await jest.advanceTimersByTimeAsync(180);
    expect(repository.renewLease).toHaveBeenCalledTimes(8);
    expect(repository.completed).toBe(false);
    release();
    await processing;
    expect(repository.completed).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  } finally { jest.useRealTimers(); }
});

test("resumes a saved extraction and valid embedding checkpoint without repeating provider work", async () => {
  const first = fixture([[1, 2, 3]]);
  await first.service.process(first.document.id);
  const { service, repository, document } = fixture([[1, 2, 3]]);
  document.processing_resume = true;
  document.processing_checkpoint_attempt = 1;
  repository.getCheckpointChunks = jest.fn(async () => first.repository.chunks);
  const internals = service as unknown as { storage: { read: () => Promise<Buffer> }; embeddings: { embedBatch: () => Promise<unknown> } };
  const read = jest.spyOn(internals.storage, "read");
  const embed = jest.spyOn(internals.embeddings, "embedBatch");
  await service.process(document.id);
  expect(repository.completed).toBe(true);
  expect(read).not.toHaveBeenCalled();
  expect(embed).not.toHaveBeenCalled();
  expect(repository.chunks).toHaveLength(1);
});

test("cannot complete or write chunks after losing the lease", async () => {
  const { service, repository, document } = fixture([[1, 2, 3]]);
  repository.renewLease = jest.fn(async () => false);
  await service.process(document.id);
  expect(repository.completed).toBe(false);
  expect(repository.chunks).toEqual([]);
  expect(repository.error?.code).toBe("LEASE_LOST");
});

test("throttles page progress persistence so large files do not need a database round trip per page", async () => {
  const { service, repository, document } = fixture([[1, 2, 3]]);
  const internals = service as unknown as { extractor: { extract: (...args: unknown[]) => Promise<unknown> } };
  const extract = internals.extractor.extract.bind(internals.extractor);
  internals.extractor.extract = async (...args) => {
    const report = args[2] as (pages: number) => Promise<void>;
    for (let page = 1; page <= 100; page += 1) await report(page);
    return extract(...args);
  };
  repository.renewLease = jest.fn(async () => true);
  await service.process(document.id);
  expect(repository.completed).toBe(true);
  const pageReports = (repository.renewLease as jest.Mock).mock.calls.filter((call) => call[2].stage === "EXTRACTING" && call[2].completed_units !== undefined);
  expect(pageReports.length).toBeGreaterThan(0);
  expect(pageReports.length).toBeLessThan(100);
});

test("moves DOCX extraction past ten percent and logs safe partial OCR details before completing", async () => {
  const log = jest.fn();
  const { service, repository, document } = fixture([[1, 2, 3]], log);
  document.file_type = "DOCX";
  const internals = service as unknown as { extractor: { extract: (...args: unknown[]) => Promise<import("../../src/domain/processing/types").ExtractedDocument> } };
  const extract = internals.extractor.extract.bind(internals.extractor);
  internals.extractor.extract = async (...args) => {
    const report = args[2] as (completed: number, total: number) => Promise<void>;
    await report(1, 25);
    return { ...await extract(...args), ocrIssues: { failedImages: 1, skippedImages: 23, errorCodes: ["OCR_RATE_LIMITED"] } };
  };
  repository.renewLease = jest.fn(async () => true);
  await service.process(document.id);
  expect(repository.renewLease).toHaveBeenCalledWith(expect.any(Object), expect.any(Date), expect.objectContaining({ stage: "EXTRACTING", percent: 11 }));
  expect(repository.completed).toBe(true);
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ event: "document_ocr_partial", failed_images: 1, skipped_images: 23, error_codes: ["OCR_RATE_LIMITED"] }));
});

test("does not reuse checkpoints after the embedding document prefix changes", async () => {
  const first = fixture([[1, 2, 3]]);
  await first.service.process(first.document.id);
  const { service, repository, document } = fixture([[4, 5, 6]]);
  document.processing_resume = true;
  document.processing_checkpoint_attempt = 1;
  repository.getCheckpointChunks = jest.fn(async () => first.repository.chunks);
  (service as unknown as { config: { inputPrefix: string } }).config.inputPrefix = "changed-prefix";
  await service.process(document.id);
  expect(repository.completed).toBe(true);
  expect(repository.chunks[0]?.embedding).toEqual([4, 5, 6]);
});

test("uses configured bounded embedding batches and persists monotonic progress", async () => {
  const { service, repository, document } = fixture([[1, 2, 3]]);
  document.processing_source = "CONTENT";
  const structured = await repository.getStructuredDocument(document.id);
  structured!.pages[0]!.elements = Array.from({ length: 40 }, (_, index) => ({ id: `p${index}`, type: "paragraph", order: index, text: `Item ${index} has several words in this paragraph for indexing` }));
  const internals = service as unknown as { config: { batchSize: number }; embeddings: { embedBatch: (texts: string[]) => Promise<number[][]> } };
  internals.config.batchSize = 4;
  const embed = jest.fn(async (texts: string[]) => texts.map(() => [1, 2, 3]));
  internals.embeddings.embedBatch = embed;
  repository.renewLease = jest.fn(async () => true);
  repository.saveChunkBatch = jest.fn(async () => undefined);
  await service.process(document.id);
  expect(repository.completed).toBe(true);
  expect(embed.mock.calls.length).toBeGreaterThan(1);
  expect(embed.mock.calls.every(([texts]) => texts.length > 0 && texts.length <= 4)).toBe(true);
  expect(repository.saveChunkBatch).toHaveBeenCalledTimes(embed.mock.calls.length);
  const values = (repository.renewLease as jest.Mock).mock.calls.map((call) => call[2].percent as number);
  expect(values).toEqual([...values].sort((a, b) => a - b));
  expect(Math.max(...values)).toBeLessThan(100);
});

function fixture(vectors: readonly (readonly number[])[], log?: (event: Record<string, unknown>) => void) { const content = Buffer.from("source"); const document = { id: "64c000000000000000000001", storage_key: "key", checksum_sha256: crypto.createHash("sha256").update(content).digest("hex"), processing_attempts: 0, version: "2", file_type: "PDF" } as DocumentRecord; let claimed = false; const structured_document = { documentId: document.id, type: "structured_document" as const, parserVersion: "test", revision: 0, pages: [{ pageNumber: 1, width: 800, height: 1000, elements: [{ id: "p1", type: "paragraph" as const, order: 1, text: "Một hai ba bốn" }] }] }; const repository: ProcessingRepository & { chunks: ChunkRecord[]; completed: boolean; fingerprint?: string; error?: { code: string; message: string } } = { chunks: [], completed: false, ensureIndexes: async () => undefined, claim: async (_id, lease) => { if (claimed) return null; claimed = true; document.processing_attempts += 1; return { document, lease_id: lease, attempt: document.processing_attempts }; }, saveExtraction: async () => undefined, saveNormalizedContent: jest.fn(async () => undefined), getStructuredDocument: jest.fn(async () => structured_document), requestContentReindex: jest.fn(), updateStructuredDocument: jest.fn(), replaceChunks: async (_claim, chunks) => { repository.chunks = chunks; }, complete: async (_claim, _count, _model, fingerprint) => { repository.completed = true; repository.fingerprint = fingerprint; return true; }, fail: async (_claim, error) => { repository.error = error; repository.chunks = []; return true; }, markStale: async () => 0, listPendingIds: async () => [], getRawText: async () => null }; const service = new ProcessingService(repository, { read: async () => content } as never, { extract: async () => ({ raw_text: "Một hai ba bốn", blocks: [{ content: "Một hai ba bốn", page_from: 1, page_to: 1 }], structured_document }) }, { embedBatch: async () => vectors }, { chunkSize: 10, overlap: 2, dimensions: 3, model: "test-model", leaseMs: 60_000 }, undefined, log); return { service, repository, document }; }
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
test("recovers expired leases and returns only pending document ids", async () => { const { service, repository } = fixture([[1, 2, 3]]); repository.markStale = jest.fn(async () => 2); repository.listPendingIds = jest.fn(async () => ["pending-1", "pending-2"]); await service.recoverOnStartup(); await expect(service.pendingDocumentIds()).resolves.toEqual(["pending-1", "pending-2"]); expect(repository.markStale).toHaveBeenCalledWith(expect.any(Date), 3); });
test("does not queue summary backfill when AI summary is disabled", async () => { const { service, repository } = fixture([[1, 2, 3]]); repository.queueMissingSummaries = jest.fn(async () => ["old-document"]); await expect(service.prepareMissingSummaries()).resolves.toEqual([]); expect(repository.queueMissingSummaries).not.toHaveBeenCalled(); });
test("queues summary backfill when AI summary is enabled", async () => {
  const { service, repository } = fixture([[1, 2, 3]]);
  repository.queueMissingSummaries = jest.fn(async () => ["old-document"]);
  (service as unknown as { summaryGenerator: DocumentSummaryGenerator }).summaryGenerator = new DocumentSummaryGenerator(undefined, { enabled: true, model: "test", timeoutMs: 1_000, maxInputChars: 1_000, maxOutputChars: 500 });
  await expect(service.prepareMissingSummaries()).resolves.toEqual(["old-document"]);
  expect(repository.queueMissingSummaries).toHaveBeenCalledTimes(1);
});

test("logs per-stage timing without document content or prompts", async () => {
  const log = jest.fn();
  const { service, document } = fixture([[1, 2, 3]], log);
  await service.process(document.id);
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ event: "document_processing_timing", total_ms: expect.any(Number), stages_ms: expect.objectContaining({ READING: expect.any(Number), EXTRACTING: expect.any(Number), CHUNKING: expect.any(Number), EMBEDDING: expect.any(Number) }) }));
  expect(JSON.stringify(log.mock.calls)).not.toContain("Một hai ba bốn");
});

test("a summary enqueue failure does not revert an indexed READY document", async () => {
  const log = jest.fn();
  const { service, repository, document } = fixture([[1, 2, 3]], log);
  const internals = service as unknown as { summaryGenerator: DocumentSummaryGenerator; onIndexed: () => Promise<void> };
  internals.summaryGenerator = new DocumentSummaryGenerator(undefined, { enabled: true, model: "test", timeoutMs: 1000, maxInputChars: 1000, maxOutputChars: 100 });
  internals.onIndexed = async () => { throw new Error("queue unavailable"); };
  await service.process(document.id);
  expect(repository.completed).toBe(true);
  expect(repository.error).toBeUndefined();
  expect(log).toHaveBeenCalledWith({ event: "document_summary_enqueue_deferred", document_id: document.id });
});


test('reindexing preserves embedded Word media but excludes legacy image OCR from embeddings', async()=>{
 const {service,repository,document}=fixture([[1,2,3]]);document.processing_source='CONTENT';document.file_type='DOCX';
 const structured=await repository.getStructuredDocument(document.id);if(!structured)throw Error('missing fixture');
 structured.pages[0]!.elements.push({id:'legacy-word-image',type:'image',order:2,text:'OCR text must not be searchable',media_ref:'docx-Zml4dHVyZQ',ocr_applied:true});
 repository.getStructuredDocument=jest.fn(async()=>structured);
 await service.process(document.id);
 expect(repository.completed).toBe(true);expect(repository.error).toBeUndefined();
 expect(repository.chunks.map(chunk=>chunk.content).join(' ')).not.toContain('OCR text');
 expect(structured.pages[0]!.elements.some(e=>e.id==='legacy-word-image')).toBe(true);
});

test('an image-only Word document does not receive fabricated text chunks',async()=>{
 const {service,repository,document}=fixture([[1,2,3]]);document.processing_source='CONTENT';document.file_type='DOCX';
 const structured=await repository.getStructuredDocument(document.id);if(!structured)throw Error('missing fixture');
 structured.pages[0]!.elements=[{id:'word-image',type:'image',order:1,text:'old OCR',media_ref:'docx-Zml4dHVyZQ',ocr_applied:true}];
 repository.getStructuredDocument=jest.fn(async()=>structured);
 await service.process(document.id);expect(repository.completed).not.toBe(true);expect(repository.error).toMatchObject({code:'NO_TEXT'});expect(repository.chunks).toEqual([]);
});
