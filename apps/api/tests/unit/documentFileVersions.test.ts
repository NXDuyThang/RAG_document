import { ObjectId, MongoServerError } from "mongodb";
import { fileVersionChanges, toFileVersionDto } from "../../src/domain/documents/documentFileVersions";
import { MongoDocumentRepository } from "../../src/infrastructure/mongodb/documentRepository";
import type { DocumentRecord, DocumentFileReplacement } from "../../src/domain/documents/types";

test("an unnamed revision zero has label v1 in both current and archive DTOs", () => {
  const changes = fileVersionChanges({ ...previous, version: undefined }, next);
  expect(changes.archive.version).toBe("v1");
  expect(toFileVersionDto({ ...changes.archive, version: undefined }, false).version).toBe("v1");
});

const id = "64c000000000000000000001", owner = "64a000000000000000000001";
const previous = { id, original_file_name: "old.pdf", storage_key: "secret-old-key", file_type: "PDF", mime_type: "application/pdf", file_size: 10,
  checksum_sha256: "old-hash", version: "1", status: "READY", created_by: owner, created_at: new Date("2026-01-01"), updated_at: new Date("2026-01-02"),
  category_id: id, department_id: id, allowed_department_ids: [], allowed_user_ids: [], processing_attempts: 9 } as unknown as DocumentRecord;
const next: DocumentFileReplacement = { original_file_name: "new.pdf", storage_key: "secret-new-key", file_type: "PDF", mime_type: "application/pdf", file_size: 20,
  checksum_sha256: "new-hash", version: "2", uploaded_by: owner, uploaded_at: new Date("2026-01-03") };
test("archives only original-file metadata, resets derivatives, preserves processing attempt epoch", () => {
  const { archive, values, unset } = fileVersionChanges(previous, next);
  expect(archive).toMatchObject({ revision: 0, version: "1", storage_key: "secret-old-key", uploaded_by: owner });
  expect(values).toMatchObject({ file_revision: 1, status: "PENDING", processing_source: "ORIGINAL", content_revision: 0, chunk_count: 0, ai_summary_status: "PENDING" });
  expect(values).not.toHaveProperty("processing_attempts");
  expect(unset).toHaveProperty("processing_resume"); expect(unset).toHaveProperty("ai_summary_lease_id");
  expect(JSON.stringify(toFileVersionDto(archive, false))).not.toMatch(/secret|checksum|uploaded_by/u);
});
test("repository performs one atomic CAS and one archive push without destructive cleanup", async () => {
  const update = jest.fn(async () => null);
  const repository = new MongoDocumentRepository({ collection: () => ({ findOneAndUpdate: update }) } as never);
  expect(await repository.replaceFileVersion(previous, next)).toBeNull();
  expect(update).toHaveBeenCalledTimes(1);
  const [filter, changes] = update.mock.calls[0] as unknown as [Record<string, unknown>, { $set: object; $push: object; $unset: object }];
  expect(filter).toMatchObject({ _id: new ObjectId(id), checksum_sha256: "old-hash", updated_at: previous.updated_at, deleted_at: { $exists: false }, status: { $in: ["READY", "FAILED"] }, $expr: { $eq: [{ $ifNull: ["$file_revision", 0] }, 0] } });
  expect(changes.$push).toHaveProperty("file_versions");
  expect(changes.$set).not.toHaveProperty("allowed_user_ids");
});
test("repository translates active-file checksum conflicts without leaking database details", async () => {
  const repository = new MongoDocumentRepository({ collection: () => ({ findOneAndUpdate: async () => { throw new MongoServerError({ code: 11000, message: "PRIVATE_DB" }); } }) } as never);
  await expect(repository.replaceFileVersion(previous, next)).rejects.toMatchObject({ statusCode: 409 });
});
