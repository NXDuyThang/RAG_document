import { ObjectId, type Db } from "mongodb";
import { MongoChatRepository } from "../../src/infrastructure/mongodb/ragRepository";
import type { ChatRecordInput } from "../../src/domain/rag/types";

test("persists and reloads pending source selection without a schema migration", async () => {
  const input: ChatRecordInput = {
    user_id: new ObjectId().toHexString(), session_id: "pending-session", question: "Tóm tắt 3 tài liệu", answer: "Bạn vui lòng nêu mã", status: "NO_CONTEXT", created_at: new Date(),
    citations: [], retrieved_chunk_ids: [], latency_ms: 0,
    retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" },
    conversation_context: { query: "Tóm tắt 3 tài liệu", pending_action: { kind: "document_summary", format: "prose", source_count: 3 } },
  };
  const id = new ObjectId();
  let saved: object = {};
  const collection = { insertOne: jest.fn(async (document: object) => { saved = { ...document, _id: id }; return { insertedId: id }; }), findOne: jest.fn(async () => saved) };
  const db = { collection: () => collection } as unknown as Db;
  const repository = new MongoChatRepository(db);
  await repository.create(input);
  const loaded = await repository.findLatestTurnBySession(input.user_id, input.session_id);
  expect(loaded?.conversation_context).toEqual(input.conversation_context);
  expect(loaded?.question).toBe(input.question);
  expect(collection.findOne.mock.calls[0]).toBeDefined();
});

test("latest-turn lookup restricts owner, session and expiration while including conversation/clarification turns", async () => {
  const findOne = jest.fn(async (_filter: object, _options: object) => null);
  const repository = new MongoChatRepository({ collection: () => ({ findOne }) } as unknown as Db);
  const userId = new ObjectId().toHexString();
  expect(await repository.findLatestTurnBySession(userId, "session")).toBeNull();
  const filter = findOne.mock.calls[0]![0];
  expect(filter).toMatchObject({ user_id: new ObjectId(userId), session_id: "session", expires_at: { $gt: expect.any(Date) } });
  expect(filter).not.toHaveProperty("status");
});
