import { SemanticConversationPlanner } from "../../src/domain/rag/SemanticConversationPlanner";
import { ForbiddenError } from "../../src/common/errors/httpErrors";
import type { UserRecord } from "../../src/domain/auth/types";
import type { SearchRepository } from "../../src/domain/search/types";
import type { ChatRecordInput, ChatRepository } from "../../src/domain/rag/types";
import type { LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";

const user = { id: "user", role: "USER", status: "ACTIVE" } as UserRecord;
const docId = "64c000000000000000000001";
const base: ChatRecordInput & { expires_at?: Date } = { user_id: user.id, session_id: "session", question: "Tóm tắt tài liệu A", answer: "PRIVATE_HISTORY_CONTENT", status: "COMPLETED", answer_document_ids: [docId], citations: [], retrieved_chunk_ids: [], latency_ms: 1, created_at: new Date(),
  retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" }, conversation_context: { query: "Tóm tắt nội dung", document_ids: [docId] } };

function fixture(rows: Array<typeof base>, output: unknown, allowed = true, chars = 6000) {
  const repository = { findAuthorizedDocuments: jest.fn(async () => allowed ? [{ id: docId, title: "A", document_code: "A01" }] : []) } as unknown as SearchRepository;
  const chats = { findLatestTurnBySession: async () => rows[0] ?? null, findRecentBySession: async () => rows } as unknown as ChatRepository;
  const llm = { complete: jest.fn(async (_input: LlmRequest) => JSON.stringify(output)) };
  const planner = new SemanticConversationPlanner(llm, repository, chats, { turns: 3, chars, timeoutMs: 30, maxSources: 10 });
  const run = () => planner.resolve({ question: "Giải thích thêm giúp mình", session_id: "session" }, user, null);
  return { planner, llm, run, repository, chats };
}

test.each([
  { ...base, user_id: "other-owner" }, { ...base, session_id: "other-session" },
  { ...base, expires_at: new Date(0) }, { ...base, status: "FAILED" as const },
])("excludes unsafe owner/session/lifetime/status history before the interpretation model %#", async (row) => {
  const f = fixture([row], { action: "query_documents", question: "Nội dung", scope: "all" });
  await f.run();
  const input = f.llm.complete.mock.calls[0]![0];
  expect(input.userPrompt).not.toContain("PRIVATE_HISTORY_CONTENT");
  expect(JSON.parse(input.userPrompt).history).toEqual([]);
});

test("never supplies revoked source history or its bindings to the model", async () => {
  const f = fixture([base], { action: "query_documents", question: "Nội dung", scope: "current" }, false);
  expect((await f.run()).clarification).toBeTruthy();
  expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toMatch(/PRIVATE_HISTORY_CONTENT|A01/u);
});

test("enforces the combined state/history budget and removes internal IDs from bindings", async () => {
  const f = fixture([{ ...base, answer: "LARGE".repeat(1000) }], { action: "query_documents", question: "Nội dung", scope: "current" }, true, 400);
  const result = await f.run();
  expect(result.historySourceIds).toContain(docId);
  const input = JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt);
  expect(JSON.stringify(input.history).length + JSON.stringify(input.state ?? {}).length).toBeLessThanOrEqual(400);
  expect(JSON.stringify(input)).not.toContain(docId);
  expect(input.state.sources).toEqual([{ title: "A", code: "A01" }]);
});

test("does not inherit old document bindings after a new general topic", async () => {
  const f = fixture([{ ...base, answer_document_ids: undefined, status: "CONVERSATION", question: "Vì sao bầu trời xanh?", conversation_context: undefined }, base], { action: "query_documents", question: "Nội dung", scope: "current" });
  expect((await f.run()).clarification).toBeTruthy();
});

test("fails on its own deadline even when a provider ignores cancellation", async () => {
  const f = fixture([], {});
  f.llm.complete.mockImplementationOnce(async () => new Promise<string>(() => undefined));
  await expect(f.run()).rejects.toMatchObject({ statusCode: 503 });
  expect(f.llm.complete.mock.calls[0]![0].signal?.aborted).toBe(true);
});

test("revalidates the actor before sending history and propagates revoked authentication", async () => {
  const f = fixture([base], {});
  const planner = new SemanticConversationPlanner(f.llm, f.repository, f.chats, { turns: 3, chars: 6000, timeoutMs: 30, maxSources: 10 }, undefined, async () => { throw new ForbiddenError(); });
  await expect(planner.resolve({ question: "Hỏi tiếp", session_id: "session" }, user, null)).rejects.toBeInstanceOf(ForbiddenError);
  expect(f.llm.complete).not.toHaveBeenCalled();
});
