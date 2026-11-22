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

test("looks up document session context by owner and excludes expired/social history", async () => {
  const { repository, collection } = fixture();
  expect(await repository.findLatestBySession(userId, "someone-elses-session")).toBeNull();
  expect(collection.findOne).toHaveBeenCalledWith({ user_id: new ObjectId(userId), session_id: "someone-elses-session", status: { $ne: "CONVERSATION" }, expires_at: { $gt: expect.any(Date) } }, { sort: { created_at: -1, _id: -1 } });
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
