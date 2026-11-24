import { resolveConversation } from "../../src/domain/rag/conversationContext";
import type { ChatRecordInput, ChatRepository } from "../../src/domain/rag/types";
import type { SearchRepository } from "../../src/domain/search/types";
import type { UserRecord } from "../../src/domain/auth/types";
import type { LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";

const user = { id: "64a000000000000000000001", status: "ACTIVE", role: "USER" } as UserRecord;
const documentId = "64c000000000000000000001";
const base: ChatRecordInput = {
  session_id: "session", user_id: user.id, question: "Vì sao bầu trời xanh?", answer: "Do tán xạ ánh sáng.",
  status: "CONVERSATION", citations: [], retrieved_chunk_ids: [], latency_ms: 1, created_at: new Date(),
  retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" },
};

function fixture(rows: Array<ChatRecordInput & { expires_at?: Date }>, output = '{"question":"Giải thích vì sao bầu trời xanh."}') {
  const chats: ChatRepository = { ensureIndexes: async () => undefined, create: async () => ({ id: "chat" }), findRecentBySession: jest.fn(async () => rows) };
  const repository: SearchRepository = {
    ensureIndexes: async () => undefined, findAuthorizedDocuments: jest.fn(async () => []),
    keywordCandidates: async () => [], vectorCandidates: async () => [], countIdentifierOccurrences: async () => 0,
  };
  const llm = { complete: jest.fn(async (_request: LlmRequest) => output) };
  const run = () => resolveConversation({ question: "Giải thích rõ hơn", session_id: "session" }, user, null, chats, repository, llm, { turns: 2, chars: 300, timeoutMs: 1000 });
  return { run, llm, chats };
}

test("bounds history and ignores other owners, sessions and expired turns before rewriting", async () => {
  const f = fixture([
    { ...base, user_id: "another-user", answer: "OTHER OWNER" },
    { ...base, session_id: "other-session", answer: "OTHER SESSION" },
    { ...base, expires_at: new Date(0), answer: "EXPIRED" },
    { ...base, answer: "TOO LARGE".repeat(100) },
    base,
  ]);
  expect((await f.run()).question).toBe("Giải thích vì sao bầu trời xanh.");
  const prompt = f.llm.complete.mock.calls[0]![0].userPrompt;
  expect(prompt).toContain("tán xạ");
  expect(prompt).not.toMatch(/OTHER OWNER|OTHER SESSION|EXPIRED|TOO LARGE/u);
  expect(f.chats.findRecentBySession).toHaveBeenCalledWith(user.id, "session", 2);
});

test("does not send a revoked document's prior answer to the rewrite model", async () => {
  const f = fixture([{ ...base, status: "COMPLETED", answer_document_ids: [documentId], answer: "REVOKED CONTENT", conversation_context: { query: "Câu cũ", document_ids: [documentId] } }]);
  expect((await f.run()).clarification).toBeTruthy();
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test.each(['{"clarify":true}', "invalid-json", '{"question":""}'])("asks for clarification for an unusable rewrite: %s", async (output) => {
  const f = fixture([base], output);
  expect((await f.run()).clarification).toBeTruthy();
});
