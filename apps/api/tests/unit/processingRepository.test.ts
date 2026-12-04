import { ObjectId, type Db } from "mongodb";
import { MongoProcessingRepository } from "../../src/infrastructure/mongodb/processingRepository";
import type { ProcessingClaim, SummaryClaim } from "../../src/domain/processing/types";

function fixture() {
  const documents = { updateOne: jest.fn(async (..._args: unknown[]) => ({ matchedCount: 1, modifiedCount: 1 })), updateMany: jest.fn(async (..._args: unknown[]) => ({ modifiedCount: 1 })), countDocuments: jest.fn(async (..._args: unknown[]) => 1) };
  const chunks = { bulkWrite: jest.fn(async (..._args: unknown[]) => undefined), deleteMany: jest.fn(async (..._args: unknown[]) => undefined), countDocuments: jest.fn(async (..._args: unknown[]) => 1) };
  const db = { collection: (name: string) => name === "documents" ? documents : chunks } as unknown as Db;
  const claim = { document: { id: "64b000000000000000000001" }, lease_id: "worker-a", attempt: 2 } as ProcessingClaim;
  return { repository: new MongoProcessingRepository(db), documents, chunks, claim };
}

test("heartbeat updates only the live matching owner/attempt and does not expose any user session", async () => {
  const { repository, documents, claim } = fixture();
  const progress = { stage: "EMBEDDING" as const, percent: 55, updated_at: new Date().toISOString() };
  expect(await repository.renewLease(claim, new Date(Date.now() + 60000), progress)).toBe(true);
  expect(documents.updateOne.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ _id: new ObjectId(claim.document.id), status: "PROCESSING", processing_lease_id: "worker-a", processing_attempts: 2, processing_lease_expires_at: { $gt: expect.any(Date) }, deleted_at: { $exists: false } }));
  documents.updateOne.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });
  expect(await repository.renewLease(claim, new Date(), progress)).toBe(false);
});

test.each([0, 3])("recovers only expired leases below the configured retry limit %s", async (limit) => {
  const { repository, documents } = fixture();
  const now = new Date();
  expect(await repository.markStale(now, limit)).toBe(2);
  const [failed, recovered] = documents.updateMany.mock.calls;
  expect(failed?.[0]).toEqual(expect.objectContaining({ status: "PROCESSING", processing_lease_expires_at: { $lt: now }, $expr: { $gte: [{ $ifNull: ["$processing_recoveries", 0] }, limit] } }));
  expect(recovered?.[0]).toEqual(expect.objectContaining({ $expr: { $lt: [{ $ifNull: ["$processing_recoveries", 0] }, limit] } }));
  expect(recovered?.[1]).toEqual(expect.objectContaining({ $set: { status: "PENDING", processing_resume: true, updated_at: now }, $inc: { processing_recoveries: 1 } }));
});

test("a stale worker cannot write an embedding checkpoint", async () => {
  const { repository, documents, chunks, claim } = fixture();
  documents.countDocuments.mockResolvedValue(0);
  await expect(repository.saveChunkBatch(claim, [])).rejects.toThrow("LEASE_LOST");
  expect(chunks.bulkWrite).not.toHaveBeenCalled();
});

test("finalizing chunks preserves newer attempts and checks the exact current count", async () => {
  const { repository, chunks, claim } = fixture();
  await repository.finishChunkBatches(claim, 1);
  expect(chunks.deleteMany).toHaveBeenCalledWith({ document_id: new ObjectId(claim.document.id), processing_attempt: { $lt: 2 } });
  chunks.countDocuments.mockResolvedValue(0);
  await expect(repository.finishChunkBatches(claim, 1)).rejects.toThrow("CHUNK_COUNT_INVALID");
});

test("summary commits require live ownership, READY, matching revision/attempt and nondeleted source", async () => {
  const { repository, documents, claim } = fixture();
  const summaryClaim: SummaryClaim = { document: { ...claim.document, content_revision: 3, processing_attempts: 2 }, leaseId: "summary-owner" };
  expect(await repository.completeSummary(summaryClaim, { status: "READY", text: "safe", model: "test", contentRevision: 3, updatedAt: new Date() })).toBe(true);
  expect(documents.updateOne.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
    status: "READY", ai_summary_status: "PENDING", deleted_at: { $exists: false }, ai_summary_lease_id: "summary-owner",
    processing_attempts: 2, ai_summary_lease_expires_at: { $gt: expect.any(Date) },
    $expr: { $eq: [{ $ifNull: ["$content_revision", 0] }, 3] },
  }));
  documents.updateOne.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });
  expect(await repository.completeSummary(summaryClaim, { status: "DISABLED", updatedAt: new Date() })).toBe(false);
  expect(await repository.renewSummaryLease(summaryClaim, new Date())).toBe(false);
});

test("summary persistence rejects mismatched result revisions and pending results without a write", async () => {
  const { repository, documents, claim } = fixture();
  const summaryClaim: SummaryClaim = { document: { ...claim.document, content_revision: 3 }, leaseId: "owner" };
  expect(await repository.completeSummary(summaryClaim, { status: "READY", text: "old", model: "test", contentRevision: 2, updatedAt: new Date() })).toBe(false);
  expect(await repository.completeSummary(summaryClaim, { status: "PENDING", updatedAt: new Date() })).toBe(false);
  expect(documents.updateOne).not.toHaveBeenCalled();
});

test("summary claim rejects invalid ids and bounds attempts atomically without claiming other states", async () => {
  const { repository } = fixture();
  const findOneAndUpdate = jest.fn(async () => null);
  (repository as unknown as { documents: { findOneAndUpdate: unknown } }).documents.findOneAndUpdate = findOneAndUpdate;
  await expect(repository.claimSummary("invalid", "owner", new Date(), 4)).resolves.toBeNull();
  expect(findOneAndUpdate).not.toHaveBeenCalled();
  await expect(repository.claimSummary("64b000000000000000000001", "owner", new Date(), 4)).resolves.toBeNull();
  expect(findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: "READY", ai_summary_status: "PENDING", deleted_at: { $exists: false }, $or: expect.any(Array), $expr: { $lt: [{ $ifNull: ["$ai_summary_attempts", 0] }, 4] } }), expect.anything(), expect.anything());
});

test("backfilling missing summaries keeps READY status, chunks and processing fingerprint", async () => {
  const { repository, documents } = fixture();
  const id = new ObjectId("64b000000000000000000001");
  Object.assign(documents, { find: jest.fn(() => ({ toArray: async () => [{ _id: id }] })) });
  const internals = repository as unknown as { contents: { countDocuments: unknown } };
  internals.contents.countDocuments = jest.fn(async () => 1);
  await expect(repository.queueMissingSummaries()).resolves.toEqual([id.toHexString()]);
  const update = documents.updateOne.mock.calls[0]?.[1] as { $set: Record<string, unknown>; $unset: Record<string, unknown> };
  expect(update.$set.ai_summary_status).toBe("PENDING");
  expect(update.$set).not.toHaveProperty("status");
  expect(update.$set).not.toHaveProperty("chunk_count");
  expect(update.$unset).not.toHaveProperty("processing_fingerprint");
});
