import { Db, MongoServerError, ObjectId } from "mongodb";
import { MongoDocumentAudioRepository } from "../../src/infrastructure/mongodb/documentAudioRepository";
import type { DocumentAudioRecord } from "../../src/domain/documentAudio/types";

test("heartbeat extends only the matching active lease without overwriting section checkpoints", async () => {
  const collection = { updateOne: jest.fn().mockResolvedValueOnce({ matchedCount: 1 }).mockResolvedValueOnce({ matchedCount: 0 }) };
  const repo = new MongoDocumentAudioRepository({ collection: () => collection } as unknown as Db);
  const now = new Date(), expires = new Date(now.getTime() + 10000), id = "64d000000000000000000001";
  expect(await repo.renewLease(id, "generation", now, expires)).toBe(true);
  expect(collection.updateOne).toHaveBeenCalledWith({ document_id: new ObjectId(id), id: "generation", status: { $in: ["PENDING", "PROCESSING"] }, lease_expires_at: { $gt: now } }, { $max: { lease_expires_at: expires } });
  expect(await repo.renewLease(id, "stale", now, expires)).toBe(false);
});

test("Mongo audio uses a unique BSON document key and handles concurrent first-generation insertion", async () => {
  const collection = { createIndex: jest.fn(), insertOne: jest.fn().mockRejectedValue(new MongoServerError({ code: 11000, message: "duplicate" })) };
  const repo = new MongoDocumentAudioRepository({ collection: () => collection } as unknown as Db);
  await repo.ensureIndexes();
  expect(collection.createIndex).toHaveBeenCalledWith({ document_id: 1 }, expect.objectContaining({ unique: true }));
  const record = { document_id: "64d000000000000000000001", created_by: "64a000000000000000000001" } as DocumentAudioRecord;
  expect(await repo.claim(record, null, new Date())).toBe(false);
  expect(collection.insertOne).toHaveBeenCalledWith(expect.objectContaining({ document_id: new ObjectId(record.document_id), created_by: new ObjectId(record.created_by) }));
});

test("Mongo audio fences publication by generation, active status and unexpired stored lease", async () => {
  const collection = { replaceOne: jest.fn().mockResolvedValue({ matchedCount: 0 }) };
  const repo = new MongoDocumentAudioRepository({ collection: () => collection } as unknown as Db);
  const now = new Date();
  const record = { document_id: "64d000000000000000000001", created_by: "64a000000000000000000001", id: "new-generation", status: "READY" } as DocumentAudioRecord;
  expect(await repo.save(record, now)).toBe(false);
  expect(collection.replaceOne).toHaveBeenCalledWith({ document_id: new ObjectId(record.document_id), id: record.id, status: { $in: ["PENDING", "PROCESSING"] }, lease_expires_at: { $gt: now } }, expect.objectContaining({ status: "READY" }));
  expect(await repo.claim(record, "previous-generation", now)).toBe(false);
  expect(collection.replaceOne.mock.calls[1]?.[0]).toMatchObject({ id: "previous-generation", $or: [{ status: { $nin: ["PENDING", "PROCESSING"] } }, { lease_expires_at: { $lte: now } }] });
});

test("Mongo audio restores a retained generation only through the current deletion lock", async () => {
  const collection = { replaceOne: jest.fn().mockResolvedValue({ matchedCount: 1 }) };
  const repo = new MongoDocumentAudioRepository({ collection: () => collection } as unknown as Db);
  const now = new Date();
  const restored = { document_id: "64d000000000000000000001", created_by: "64a000000000000000000001", id: "old-version", status: "READY" } as DocumentAudioRecord;
  expect(await repo.save(restored, now, "deletion-lock")).toBe(true);
  expect(collection.replaceOne.mock.calls[0]?.[0]).toMatchObject({ id: "deletion-lock", lease_expires_at: { $gt: now } });
  expect(collection.replaceOne.mock.calls[0]?.[1]).toMatchObject({ id: "old-version", status: "READY" });
});
