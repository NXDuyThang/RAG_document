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

test("looks up session context by owner and excludes expired history", async () => {
  const { repository, collection } = fixture();
  expect(await repository.findLatestBySession(userId, "someone-elses-session")).toBeNull();
  expect(collection.findOne).toHaveBeenCalledWith({ user_id: new ObjectId(userId), session_id: "someone-elses-session", expires_at: { $gt: expect.any(Date) } }, { sort: { created_at: -1, _id: -1 } });
});

test("reads legacy records without requiring a migration", async () => {
  const { repository, collection } = fixture();
  collection.findOne.mockResolvedValue({ ...record, _id: new ObjectId(), user_id: new ObjectId(userId), answer_document_ids: undefined, expires_at: new Date(Date.now() + 1000) });
  const latest = await repository.findLatestBySession(userId, "session");
  expect(latest?.answer_document_ids).toBeUndefined();
});
