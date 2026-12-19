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
  const chats: ChatRepository = { ensureIndexes: async () => undefined, create: async () => ({ id: "chat" }), findRecentBySession: jest.fn(async () => rows), findLatestBySession: jest.fn(async () => rows[0] ?? null) };
  const repository: SearchRepository = {
    ensureIndexes: async () => undefined, findAuthorizedDocuments: jest.fn(async () => []),
    keywordCandidates: async () => [], vectorCandidates: async () => [], countIdentifierOccurrences: async () => 0,
  };
  const llm = { complete: jest.fn(async (_request: LlmRequest) => output) };
  const run = (question = "Giải thích rõ hơn") => resolveConversation({ question, session_id: "session" }, user, null, chats, repository, llm, { turns: 2, chars: 300, timeoutMs: 1000 });
  return { run, llm, chats, repository };
}

test("bounds history and ignores other owners, sessions and expired turns before rewriting", async () => {
  const f = fixture([
    { ...base, user_id: "another-user", answer: "OTHER OWNER" },
    { ...base, session_id: "other-session", answer: "OTHER SESSION" },
    { ...base, expires_at: new Date(0), answer: "EXPIRED" },
    { ...base, status: "COMPLETED", answer_document_ids: [documentId], answer: "TOO LARGE".repeat(100) },
    base,
  ]);
  jest.spyOn(f.repository, "findAuthorizedDocuments").mockResolvedValue([{ id: documentId, title: "Quy trình" }]);
  expect((await f.run("Ý thứ hai là gì?")).question).toBe("Giải thích vì sao bầu trời xanh.");
  const prompt = f.llm.complete.mock.calls[0]![0].userPrompt;
  expect(JSON.parse(prompt).history.some((entry: { answer_truncated?: boolean }) => entry.answer_truncated)).toBe(true);
  expect(prompt).toContain("TOO LARGE");
  expect(prompt).not.toMatch(/OTHER OWNER|OTHER SESSION|EXPIRED|Do tán xạ ánh sáng/u);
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

test("releases the old source filter when a follow-up explicitly names a new document", async () => {
  const f = fixture([{ ...base, status: "COMPLETED", answer_document_ids: [documentId], conversation_context: { query: "Tóm tắt A", document_ids: [documentId] } }], '{"question":"Tóm tắt tài liệu baocao"}');
  jest.spyOn(f.repository, "findAuthorizedDocuments").mockResolvedValue([{ id: documentId, title: "A" }]);
  expect(await f.run("Còn báo cáo thì sao?")).toEqual({ question: "Tóm tắt tài liệu baocao", context: undefined, historySourceIds: [documentId] });
});

test("does not interpret nằm in a category count as the fifth document", async () => {
  const f = fixture([]);
  const question = "Có bao nhiêu tài liệu nằm trong danh mục Quy trình?";
  expect(await f.run(question)).toEqual({ question });
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test.each([
  { ...base, user_id: "other-owner", status: "NO_CONTEXT" as const, question: "Tóm tắt tài liệu A" },
  { ...base, session_id: "other-session", status: "NO_CONTEXT" as const, question: "Tóm tắt tài liệu A" },
  { ...base, expires_at: new Date(0), status: "NO_CONTEXT" as const, question: "Tóm tắt tài liệu A" },
  { ...base, status: "FAILED" as const, question: "Tóm tắt tài liệu A" },
  base,
])("does not reuse an invalid or unrelated correction anchor %#", async (row) => {
  const f = fixture([row]);
  expect((await f.run("ý của tôi là tài liệu AI")).clarification).toBeTruthy();
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("preserves table format when correcting a refused summary without inheriting the old filter", async () => {
  const f = fixture([{ ...base, status: "NO_CONTEXT", question: "Lập bảng tóm tắt tài liệu A", conversation_context: { query: "old", document_ids: [documentId] } }]);
  expect(await f.run("ý của tôi là tài liệu AI")).toEqual({ question: "Lập bảng tóm tắt tai lieu ai" });
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("accepts a self-contained catalogue correction without requiring a prior summary", async () => {
  const f = fixture([]);
  expect(await f.run("ý của tôi là hệ thống này có bao nhiêu loại tài liệu")).toEqual({ question: "he thong nay co bao nhieu loai tai lieu" });
  expect(f.llm.complete).not.toHaveBeenCalled();
});


test.each(['bạn hãy nói rõ hơn được không', 'Giải thích thêm giúp mình', 'trình bày cụ thể hơn giúp tôi'])('legacy resolver expands a validated prior topic without an extra model call: %s', async question => {
  const topic = 'Trong giai đoạn 2, kiểm định nào áp dụng cho tệp tải lên?';
  const f = fixture([{ ...base, question: topic, status: 'COMPLETED', answer_document_ids: [documentId], conversation_context: { query: topic, document_ids: [documentId] } }]);
  jest.spyOn(f.repository, 'findAuthorizedDocuments').mockResolvedValue([{ id: documentId, title: 'A' }]);
  const result = await f.run(question);
  expect(result.question).toContain(topic);
  expect(result.context?.document_ids).toEqual([documentId]);
  expect(f.llm.complete).not.toHaveBeenCalled();
});


test('elaboration checks all answer provenance even when the focused context has only one document', async () => {
 const hidden = '64c000000000000000000002';
 const f = fixture([{ ...base, status: 'COMPLETED', answer_document_ids: [documentId, hidden], conversation_context: { query: 'So sánh hai nguồn', document_ids: [documentId] } }]);
 jest.spyOn(f.repository, 'findAuthorizedDocuments').mockResolvedValue([{ id: documentId, title: 'A' }]);
 expect((await f.run('nói rõ hơn')).clarification).toBeTruthy();
 expect(f.llm.complete).not.toHaveBeenCalled();
});


test.each(['tạo bảng giúp mình','viết lại thành đoạn văn'])('legacy resolver retains the specific topic for a format change: %s',async question=>{
 const topic='Vì sao vách đá khiến lòng sông Đà hẹp và ít nắng?';
 const f=fixture([{...base,question:topic,status:'COMPLETED',answer_document_ids:[documentId],conversation_context:{query:topic,document_ids:[documentId]}}]);
 jest.spyOn(f.repository,'findAuthorizedDocuments').mockResolvedValue([{id:documentId,title:'A'}]);
 const result=await f.run(question);
 expect(result.question).toContain(topic);
 expect(result.context?.document_ids).toEqual([documentId]);
 expect(f.llm.complete).not.toHaveBeenCalled();
});


test('legacy interpretation honors the answer-history opt-out',async()=>{
 const f=fixture([base]);await resolveConversation({question:'Giải thích ý thứ hai',session_id:'session'},user,null,f.chats,f.repository,f.llm,{turns:5,chars:6000,timeoutMs:1000,includeHistoryAnswers:false});
 expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toContain(base.answer!);
});
test('legacy interpretation rechecks source access immediately before sending prior answers',async()=>{
 const f=fixture([{...base,status:'COMPLETED',answer_document_ids:[documentId],conversation_context:{query:'Quy trình',document_ids:[documentId]}}]);let reads=0;
 jest.spyOn(f.repository,'findAuthorizedDocuments').mockImplementation(async()=>++reads<3?[{id:documentId,title:'A'}]:[]);
 const result=await f.run('Giải thích ý thứ hai');expect(result.clarification).toBeTruthy();expect(f.llm.complete).not.toHaveBeenCalled();
});
