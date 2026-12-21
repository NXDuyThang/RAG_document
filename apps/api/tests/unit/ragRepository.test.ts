import { ObjectId, type Db } from "mongodb";
import { MongoChatRepository } from "../../src/infrastructure/mongodb/ragRepository";
import type { ChatRecordInput } from "../../src/domain/rag/types";

const userId = "64a000000000000000000001";
const docId = "64c000000000000000000001";
const record: ChatRecordInput = { user_id: userId, session_id: "session", question: "Câu hỏi", answer: "Câu trả lời", status: "COMPLETED", retrieved_chunk_ids: [], citations: [], answer_document_ids: [docId], retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" }, latency_ms: 1, created_at: new Date() };

function fixture() {
  const collection = { insertOne: jest.fn(async (_input: unknown) => ({ insertedId: new ObjectId() })), findOne: jest.fn(async (_query: unknown, _options?: unknown): Promise<unknown> => null) };
  const db = { collection: () => collection } as unknown as Db;
  return { repository: new MongoChatRepository(db), collection };
}

test("stores answer provenance as ObjectIds and decodes it on reading", async () => {
  const { repository, collection } = fixture();
  await repository.create(record);
  const stored = collection.insertOne.mock.calls[0]![0] as Record<string, unknown>;
  expect(stored.answer_document_ids).toEqual([new ObjectId(docId)]);
  collection.findOne.mockResolvedValue({ ...stored, _id: new ObjectId() });
  const latest = await repository.findLatestBySession(userId, "session");
  expect(latest?.answer_document_ids).toEqual([docId]);
});

test("round-trips structured conversation context for follow-up resolution", async () => {
  const { repository, collection } = fixture();
  const context = { query: "Liệt kê danh sách tài liệu", filters: { category_id: "64b000000000000000000001" }, listed_document_ids: [docId] };
  await repository.create({ ...record, conversation_context: context });
  const stored = collection.insertOne.mock.calls[0]![0] as Record<string, unknown>;
  collection.findOne.mockResolvedValue({ ...stored, _id: new ObjectId() });
  expect((await repository.findLatestBySession(userId, "session"))?.conversation_context).toEqual(context);
});

test("looks up document session context by owner and excludes expired/social history", async () => {
  const { repository, collection } = fixture();
  expect(await repository.findLatestBySession(userId, "someone-elses-session")).toBeNull();
  expect(collection.findOne).toHaveBeenCalledWith({ hidden: { $ne: true }, user_id: new ObjectId(userId), session_id: "someone-elses-session", status: { $ne: "CONVERSATION" }, expires_at: { $gt: expect.any(Date) } }, { sort: { created_at: -1, _id: -1 } });
});

test("reads a bounded recent history by owner, session, success status and TTL", async () => {
  const { repository, collection } = fixture();
  const cursor = { sort: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), toArray: jest.fn(async () => []) };
  const extended = Object.assign(collection, { find: jest.fn(() => cursor) });
  await expect(repository.findRecentBySession(userId, "session", 6)).resolves.toEqual([]);
  expect(extended.find).toHaveBeenCalledWith({ hidden: { $ne: true }, user_id: new ObjectId(userId), session_id: "session", expires_at: { $gt: expect.any(Date) }, status: { $in: ["COMPLETED", "CATALOG", "CONVERSATION"] } });
  expect(cursor.limit).toHaveBeenCalledWith(6);
});

test("groups session summaries before applying pagination and matches the owner first", async () => {
  const { repository, collection } = fixture();
  const aggregate = jest.fn((_pipeline: Array<Record<string, unknown>>) => ({ toArray: async () => [{ sessions: [], total: [{ count: 3 }] }] }));
  Object.assign(collection, { aggregate });
  expect(await repository.listSessions({ owner_user_id: userId, page: 2, limit: 20 })).toEqual({ sessions: [], total: 3 });
  const pipeline = aggregate.mock.calls[0]![0];
  expect(pipeline[0]).toEqual({ $match: { hidden: { $ne: true }, user_id: new ObjectId(userId), expires_at: { $gt: expect.any(Date) } } });
  expect(pipeline.findIndex((stage) => "$group" in stage)).toBeLessThan(pipeline.findIndex((stage) => "$facet" in stage));
  expect(pipeline.at(-1)).toMatchObject({ $facet: { sessions: [{ $skip: 20 }, { $limit: 20 }, expect.any(Object)], total: [{ $count: "count" }] } });
});

test("reads legacy records without requiring a migration", async () => {
  const { repository, collection } = fixture();
  collection.findOne.mockResolvedValue({ ...record, _id: new ObjectId(), user_id: new ObjectId(userId), answer_document_ids: undefined, expires_at: new Date(Date.now() + 1000) });
  const latest = await repository.findLatestBySession(userId, "session");
  expect(latest?.answer_document_ids).toBeUndefined();
});

test("round-trips document-level metadata and relation citations without inventing chunk IDs", async () => {
  const { repository, collection } = fixture();
  const targetId = "64c000000000000000000002";
  const relationId = "64d000000000000000000001";
  const citations: ChatRecordInput["citations"] = [
    { document_id: docId, document_title: "Metadata", source_kind: "METADATA", chunk_id: null, excerpt: "Thông tin" },
    { document_id: docId, document_title: "Quan hệ", source_kind: "RELATION", chunk_id: null, related_document_id: targetId, relation_id: relationId, excerpt: "Quan hệ" },
  ];
  await repository.create({ ...record, citations, answer_document_ids: [docId, targetId] });
  const stored = collection.insertOne.mock.calls[0]![0] as Record<string, unknown>;
  collection.findOne.mockResolvedValue({ ...stored, _id: new ObjectId() });
  const decoded = await repository.findLatestBySession(userId, "session");
  expect(decoded?.citations).toEqual(citations);
  expect(decoded?.retrieved_chunk_ids).toEqual([]);
});

test("changes only live sessions of the owner and restores only hidden turns", async () => {
  const { repository, collection } = fixture();
  const updateMany = jest.fn().mockResolvedValueOnce({matchedCount: 1}).mockResolvedValue({matchedCount: 0});
  Object.assign(collection, {updateMany});
  expect(await repository.changeSession(userId, "s", {deleted: true})).toBe(true);
  const scope = {user_id: new ObjectId(userId), session_id: "s", expires_at: {$gt: expect.any(Date)}};
  expect(updateMany).toHaveBeenCalledWith({...scope, hidden: {$ne: true}}, {$set: {hidden: true}});
  expect(await repository.changeSession(userId, "s", {deleted: false})).toBe(false);
  expect(updateMany).toHaveBeenCalledWith({...scope, hidden: true}, {$set: {hidden: false}});
});
