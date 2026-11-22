import { ObjectId, type Db } from "mongodb";
import { MongoProcessingRepository } from "../../src/infrastructure/mongodb/processingRepository";
import type { ProcessingClaim } from "../../src/domain/processing/types";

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
