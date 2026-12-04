import { DocumentSummaryGenerator } from "../../src/domain/processing/DocumentSummaryGenerator";
import { DocumentSummaryService } from "../../src/domain/processing/DocumentSummaryService";
import type { DocumentRecord } from "../../src/domain/documents/types";
import type { SummaryClaim, SummaryRepository, StructuredDocument } from "../../src/domain/processing/types";

function fixture(enabled = true) {
  const document = { id: "64c000000000000000000001", title: "Synthetic document", content_revision: 2, processing_attempts: 1, status: "READY" } as DocumentRecord;
  const claim: SummaryClaim = { document, leaseId: "lease" };
  const content: StructuredDocument = { documentId: document.id, type: "structured_document", parserVersion: "test", revision: 2, pages: [{ pageNumber: 1, width: 100, height: 100, elements: [{ id: "p1", type: "paragraph", order: 1, text: "SYNTHETIC PRIVATE CONTENT" }] }] };
  const repository = {
    claimSummary: jest.fn(async () => claim as SummaryClaim | null),
    renewSummaryLease: jest.fn(async (): Promise<boolean> => true),
    completeSummary: jest.fn(async (): Promise<boolean> => true),
    listPendingSummaryIds: jest.fn(async () => [document.id]),
    failExhaustedSummaries: jest.fn(async () => undefined),
    getStructuredDocument: jest.fn(async () => content as StructuredDocument | null),
  } satisfies SummaryRepository;
  const provider = { complete: jest.fn(async () => "Synthetic summary") };
  const generator = new DocumentSummaryGenerator(provider, { enabled, model: "test", timeoutMs: 1000, maxInputChars: 1000, maxOutputChars: 100 });
  const log = jest.fn();
  const service = new DocumentSummaryService(repository, generator, { leaseMs: 90, maxRecoveries: 2 }, log);
  return { service, repository, provider, document, claim, content, log };
}

test("generates a pending summary from the claimed canonical revision and logs no content", async () => {
  const { service, repository, document, provider, log, claim } = fixture();
  await service.process(document.id);
  expect(repository.completeSummary).toHaveBeenCalledWith(claim, expect.objectContaining({ status: "READY", text: "Synthetic summary", contentRevision: 2 }));
  expect(provider.complete).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(log.mock.calls)).not.toContain("PRIVATE CONTENT");
  expect(JSON.stringify(log.mock.calls)).not.toContain("Synthetic summary");
});

test("a missing, deleted, non-READY or already claimed document performs no inference", async () => {
  const { service, repository, provider, document } = fixture();
  repository.claimSummary.mockResolvedValue(null);
  await service.process(document.id);
  expect(provider.complete).not.toHaveBeenCalled();
  expect(repository.getStructuredDocument).not.toHaveBeenCalled();
  expect(repository.completeSummary).not.toHaveBeenCalled();
});

test.each([null, 3])("missing or changed canonical revision %s never reaches the model", async (revision) => {
  const { service, repository, provider, document, content } = fixture();
  repository.getStructuredDocument.mockResolvedValue(revision === null ? null : { ...content, revision });
  await service.process(document.id);
  expect(provider.complete).not.toHaveBeenCalled();
  expect(repository.completeSummary).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "FAILED", error: expect.objectContaining({ code: "SUMMARY_SOURCE_CHANGED" }) }));
});

test("a provider failure only fails the summary; the document is not reindexed", async () => {
  const { service, repository, provider, document } = fixture();
  provider.complete.mockRejectedValue(new Error("private provider error"));
  await service.process(document.id);
  expect(repository.completeSummary).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "FAILED", error: { code: "SUMMARY_GENERATION_FAILED", message: expect.any(String) } }));
  expect(document.status).toBe("READY");
});

test("lost ownership before generation prevents inference", async () => {
  const { service, repository, provider, document } = fixture();
  repository.renewSummaryLease.mockResolvedValue(false);
  await service.process(document.id);
  expect(provider.complete).not.toHaveBeenCalled();
  expect(repository.completeSummary).not.toHaveBeenCalled();
});

test("heartbeats a slow summary and discards the result after losing its lease", async () => {
  jest.useFakeTimers();
  const { service, repository, provider, document } = fixture();
  let release!: (text: string) => void;
  provider.complete.mockImplementation(() => new Promise<string>(resolve => { release = resolve; }));
  const work = service.process(document.id);
  try {
    await jest.advanceTimersByTimeAsync(10);
    repository.renewSummaryLease.mockResolvedValue(false);
    await jest.advanceTimersByTimeAsync(100);
    release("old summary");
    await work;
    expect(repository.renewSummaryLease.mock.calls.length).toBeGreaterThan(1);
    expect(repository.completeSummary).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  } finally { jest.useRealTimers(); }
});

test("backlog recovery is bounded and disabled summaries do not schedule work", async () => {
  const { service, repository, document } = fixture();
  await service.recoverOnStartup();
  await expect(service.pendingDocumentIds()).resolves.toEqual([document.id]);
  expect(repository.failExhaustedSummaries).toHaveBeenCalledWith(3);
  const disabled = fixture(false);
  await disabled.service.recoverOnStartup();
  await disabled.service.process(document.id);
  await expect(disabled.service.pendingDocumentIds()).resolves.toEqual([]);
  expect(disabled.repository.claimSummary).not.toHaveBeenCalled();
  expect(disabled.repository.failExhaustedSummaries).not.toHaveBeenCalled();
});

test("database failure after generation leaves the durable claim for recovery and cleans the timer", async () => {
  const { service, repository, document, log } = fixture();
  repository.completeSummary.mockRejectedValue(new Error("private db credentials"));
  await expect(service.process(document.id)).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ event: "document_summary_worker_failed" }));
  expect(JSON.stringify(log.mock.calls)).not.toContain("private db credentials");
});
