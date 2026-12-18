import { type Db, ObjectId } from "mongodb";
import { MongoNotificationRepository, notificationDocumentFilter, notificationPipeline } from "../../src/infrastructure/mongodb/notificationRepository";
import type { UserRecord } from "../../src/domain/auth/types";

const user = { id: "64a000000000000000000001", role: "USER", status: "ACTIVE", department_id: "64b000000000000000000001" } as UserRecord;
const admin = { ...user, role: "ADMIN" } as UserRecord;
function fixture() {
  const aggregate = jest.fn(), updateOne = jest.fn(async () => ({})), createIndex = jest.fn(async () => "index");
  const collection = jest.fn(() => ({ aggregate, updateOne, createIndex }));
  return { repository: new MongoNotificationRepository({ collection } as unknown as Db), aggregate, updateOne, createIndex };
}
test("owner and final ACL are filtered before projection; only admin receives other users' pending submissions", () => {
  const filter = notificationDocumentFilter(user);
  expect(filter.created_by).toEqual(new ObjectId(user.id)); expect(filter.deleted_at).toEqual({ $exists: false });
  const tracking = filter.$or[1];
  expect(tracking.status).toBeUndefined(); expect(tracking.$or).toContainEqual({ access_level: "RESTRICTED", allowed_user_ids: new ObjectId(user.id) });
  expect(notificationPipeline(user)[0]).toEqual({ $match: filter });
  expect(notificationDocumentFilter(admin).$or).toContainEqual({ submitted_at: { $exists: true }, status: "PENDING_REVIEW" });
});
test("pagination/count use the same authorized pipeline; receipt lookup is scoped to current user", async () => {
  const f = fixture(); f.aggregate.mockReturnValue({ next: async () => ({ data: [], total: [{ count: 23 }], unread: [{ count: 11 }] }) });
  expect(await f.repository.list(user, 2, 10)).toEqual({ data: [], total: 23, unread: 11 });
  const pipeline = f.aggregate.mock.calls[0]![0];
  expect(pipeline.find((s: Record<string, unknown>) => s.$lookup).$lookup.pipeline[0].$match.user_id).toEqual(new ObjectId(user.id));
  expect(pipeline.at(-1).$facet.data).toContainEqual({ $skip: 10 });
});
test("notification DTO excludes raw source fields and uses role-safe local destinations", async () => {
  const f = fixture(), row = { id: "event", kind: "REJECTED", document_id: "doc", document_title: "Đề xuất", reason: "Thiếu thông tin", created_at: new Date(), read: false, storage_key: "private", prompt: "private" };
  f.aggregate.mockReturnValue({ next: async () => ({ data: [row], total: [], unread: [] }) });
  const result = await f.repository.list(user, 1, 10);
  expect(result.data[0]).toMatchObject({ title: "Tài liệu bị từ chối", message: "Thiếu thông tin", href: "/documents/submissions" });
  expect(result.data[0]).not.toHaveProperty("storage_key"); expect(result.data[0]).not.toHaveProperty("prompt");
});
test("mark-read verifies every event's current visibility before any write", async () => {
  const f = fixture(); f.aggregate.mockReturnValue({ toArray: async () => [{ id: "own" }] });
  await expect(f.repository.markRead(user, ["own", "missing"])).rejects.toMatchObject({ statusCode: 404 });
  expect(f.updateOne).not.toHaveBeenCalled();
});
test("read receipts use unique user/event indexes and insert-only timestamps", async () => {
  const f = fixture(); await f.repository.ensureIndexes();
  expect(f.createIndex).toHaveBeenCalledWith({ user_id: 1, notification_id: 1 }, expect.objectContaining({ unique: true }));
  f.aggregate.mockReturnValue({ toArray: async () => [{ id: "own" }] });
  await f.repository.markRead(user, ["own"]);
  expect(f.updateOne).toHaveBeenCalledWith({ user_id: new ObjectId(user.id), notification_id: "own" }, { $setOnInsert: { read_at: expect.any(Date) } }, { upsert: true });
});
