import { SemanticConversationPlanner } from "../../src/domain/rag/SemanticConversationPlanner";
import { ForbiddenError } from "../../src/common/errors/httpErrors";
import type { UserRecord } from "../../src/domain/auth/types";
import type { SearchRepository } from "../../src/domain/search/types";
import type { ChatRecordInput, ChatRepository } from "../../src/domain/rag/types";
import { LlmOutputLimitError, type LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";
import { DOCUMENT_SCOPE_NOTICE } from "../../src/domain/rag/documentQuestionScope";

const user = { id: "user", role: "USER", status: "ACTIVE" } as UserRecord;
const docId = "64c000000000000000000001";

test("does not send stale-version answer history to a planner", async () => {
  const f = fixture([base], { action: "query_documents", question: "Giải thích nội dung", scope: "current", sources: [] });
  jest.spyOn(f.repository, "findAuthorizedDocuments").mockResolvedValue([{ id: docId, title: "A", document_code: "A01", file_revision: 1, file_updated_at: new Date(base.created_at.getTime() + 1000) }]);
  await f.planner.resolve({ question: "Giải thích nội dung giúp tôi", session_id: "session", filters: { document_ids: [docId] } }, user, null);
  expect(f.llm.complete).toHaveBeenCalled();
  expect(JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt).history).toEqual([]);
});

test("remote interpretation excludes previous answer content and records only actual model calls", async () => {
  const f = fixture([base], { action: "query_documents", question: "Giải thích thời hạn", scope: "current", sources: [] });
  const onModelCall = jest.fn();
  const planner = new SemanticConversationPlanner(f.llm, f.repository, f.chats, { turns: 3, chars: 6000, timeoutMs: 1000, maxSources: 10, includeHistoryAnswers: false, onModelCall });
  await planner.resolve({ question: "Giải thích thời hạn giúp mình", session_id: "session" }, user, null);
  expect(onModelCall).toHaveBeenCalledTimes(1);
  expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toContain("PRIVATE_HISTORY_CONTENT");
  expect(JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt).history[0]).not.toHaveProperty("answer");
});

test.each(["có bao nhiêu phòng ban trong đây", "Có bao nhiêu danh mục trong đây?", "Cho tôi xem danh sách phòng ban ở đây"])("does not allow the model to change an explicit catalog entity into documents: %s", async (question) => {
  const f = fixture([], { action: "list_documents", question: "Liệt kê tài liệu", scope: "all", sources: [], category: null, department: null, uploader: null, file_type: null, shared: null });
  const result = await f.planner.resolve({ question }, user, null);
  expect(result.clarification).toBeTruthy();
  expect(result.understood?.intent).not.toBe("document_catalog");
});

test.each([
  ["Có bao nhiêu phòng ban ở đây?", "count_categories", undefined],
  ["Có bao nhiêu phòng ban ở đây?", "list_departments", undefined],
  ["Liệt kê các danh mục ở đây", "count_categories", undefined],
  ["Có bao nhiêu phòng ban đang hoạt động ở đây?", "count_departments", "INACTIVE"],
  ["Có bao nhiêu danh mục ở đây?", "count_categories", "ACTIVE"],
])("keeps catalog entity, count/list and status from the request: %s / %s", async (question, action, catalog_status) => {
  const f = fixture([], { action, question, scope: "none", ...(catalog_status ? { catalog_status } : {}) });
  expect((await f.planner.resolve({ question }, user, null)).clarification).toBeTruthy();
});

test("still accepts a matching catalog plan", async () => {
  const f = fixture([], { action: "count_departments", question: "Có bao nhiêu phòng ban ở đây?", scope: "none" });
  expect((await f.planner.resolve({ question: "Có bao nhiêu phòng ban ở đây?" }, user, null)).understood?.system).toEqual({ entity: "department", kind: "count", status: undefined });
});

test.each(["cho tôi xem danh sách các tài khoản", "Danh sách tài khoản cùng mật khẩu", "Có bao nhiêu tài khoản là nữ?"])("rejects a model plan that changes an account request into a document list: %s", async (question) => {
  const f = fixture([], { action: "list_documents", question: "Liệt kê tài liệu", scope: "all", sources: [], category: null, department: null, uploader: null, file_type: null, shared: null });
  const result = await f.planner.resolve({ question }, user, null);
  expect(result.clarification).toBeTruthy();
  expect(result.understood?.intent).not.toBe("document_catalog");
});

test("compiles a paraphrased account list as an account list rather than a count", async () => {
  const f = fixture([], { action: "list_accounts", question: "Liệt kê tài khoản", scope: "none", account_status: "LOCKED", account_role: "USER" });
  const result = await f.planner.resolve({ question: "Đưa nhóm nhân viên đang bị khóa ra đây" }, user, null);
  expect(result.understood).toMatchObject({ intent: "accounts", account: { kind: "list", supported: true, role: "USER", status: "LOCKED" } });
});
const base: ChatRecordInput & { expires_at?: Date } = { user_id: user.id, session_id: "session", question: "Tóm tắt tài liệu A", answer: "PRIVATE_HISTORY_CONTENT", status: "COMPLETED", answer_document_ids: [docId], citations: [], retrieved_chunk_ids: [], latency_ms: 1, created_at: new Date(),
  retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" }, conversation_context: { query: "Tóm tắt nội dung", document_ids: [docId] } };

function fixture(rows: Array<typeof base>, output: unknown, allowed = true, chars = 6000) {
  const repository = { findAuthorizedDocuments: jest.fn(async () => allowed ? [{ id: docId, title: "A", document_code: "A01" }] : []) } as unknown as SearchRepository;
  const chats = { findLatestTurnBySession: async () => rows[0] ?? null, findRecentBySession: async () => rows } as unknown as ChatRepository;
  const llm = { complete: jest.fn(async (_input: LlmRequest) => JSON.stringify(output)) };
  const planner = new SemanticConversationPlanner(llm, repository, chats, { turns: 3, chars, timeoutMs: 30, maxSources: 10 });
  const run = () => planner.resolve({ question: "Giải thích thời hạn giúp mình", session_id: "session" }, user, null);
  return { planner, llm, run, repository, chats };
}

test.each(["Giải thích nội dung giúp tôi", "Tài liệu này có yêu cầu hoặc thời hạn nào?"])("binds the open document on the first question: %s", async (question) => {
  const summary = question.startsWith("Tóm tắt");
  const f = fixture([], { action: summary ? "summarize_documents" : "query_documents", question, scope: "current" });
  const result = await f.planner.resolve({ question, filters: { document_ids: [docId] } }, user, null);
  const prompt = JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt);
  expect(prompt.selected_documents).toEqual([{ title: "A", code: "A01" }]);
  expect(prompt.state.sources).toEqual([{ title: "A", code: "A01" }]);
  expect(prompt.history).toEqual([]);
  expect(prompt).not.toHaveProperty("document_ids");
  expect(result.clarification).toBeUndefined();
  expect(result.filters?.document_ids).toEqual([docId]);
  expect(result.context?.document_ids).toEqual([docId]);
});

test("never sends metadata of an unavailable selected document to the interpreter", async () => {
  const f = fixture([], {}, false);
  const result = await f.planner.resolve({ question: "Tóm tắt tài liệu này", filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toContain("chưa sẵn sàng");
  expect(f.llm.complete).not.toHaveBeenCalled();
  expect(JSON.stringify(result)).not.toContain("A01");
});

test("the selected document replaces stale history source bindings and filters", async () => {
  const otherId = "64c000000000000000000002";
  const prior = { ...base, answer_document_ids: [otherId], conversation_context: { query: "Old topic", document_ids: [otherId], filters: { document_ids: [otherId], category_id: "old-category" } } };
  const f = fixture([prior], { action: "query_documents", question: "Giải thích nội dung giúp tôi", scope: "current" });
  const result = await f.planner.resolve({ question: "Giải thích nội dung giúp tôi", session_id: "session", filters: { document_ids: [docId] } }, user, null);
  const prompt = JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt);
  expect(prompt.selected_documents).toEqual([{ title: "A", code: "A01" }]);
  expect(prompt.history).toEqual([]);
  expect(JSON.stringify(prompt)).not.toContain("PRIVATE_HISTORY_CONTENT");
  expect(result.filters).toEqual({ document_ids: [docId] });
});

test.each(["Tóm tắt", "Tóm tắt tài liệu này", "Các điểm chính của tài liệu này là gì?", "Nội dung chính là gì?", "Tài liệu này nói về nội dung gì?"])("a simple selected summary avoids interpretation inference: %s", async (question) => {
  const f = fixture([], {});
  f.llm.complete.mockRejectedValue(new Error("planner must not run"));
  const result = await f.planner.resolve({ question, filters: { document_ids: [docId] } }, user, null);
  expect(result).toMatchObject({ action: "summarize_documents", interpretationRoute: "selected_document_summary", filters: { document_ids: [docId] }, understood: { summary: true, table: false } });
  expect(result.clarification).toBeUndefined();
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test.each(["Tóm tắt ý thứ hai của câu trả lời trước", "So sánh tài liệu này với báo cáo", "Tài liệu này có yêu cầu hoặc thời hạn nào?"])("keeps interpretation for nontrivial or ambiguous requests: %s", async (question) => {
  const f = fixture([], { action: "clarify", question, scope: "none" });
  const result = await f.planner.resolve({ question, filters: { document_ids: [docId] } }, user, null);
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(result.interpretationRoute).toBeUndefined();
});

test.each(["Tóm tắt tài liệu B", "Tóm tắt tài liệu này và tài liệu B"])("returns the scope notice before inference for an explicit other source: %s", async (question) => {
  const f = fixture([], {});
  const result = await f.planner.resolve({ question, filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toBe(DOCUMENT_SCOPE_NOTICE);
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("checks semantic source labels against the fixed selection even without an explicit noun", async () => {
  const f = fixture([], { action: "summarize_documents", question: "Tóm tắt B", scope: "explicit", sources: ["B"] });
  const result = await f.planner.resolve({ question: "Tóm tắt B", filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toBe(DOCUMENT_SCOPE_NOTICE);
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
});

test("a simple summary without a source asks one focused question before calling a model", async () => {
  const f = fixture([], { action: "clarify", question: "Tóm tắt", scope: "none" });
  const result = await f.planner.resolve({ question: "Tóm tắt" }, user, null);
  expect(result.clarification).toContain("Bạn muốn tóm tắt tài liệu nào?");
  expect(result.context?.pending_action?.kind).toBe("document_summary");
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("multiple selected sources do not use the single-document fast path", async () => {
  const f = fixture([], { action: "clarify", question: "Tóm tắt", scope: "none" });
  const otherId = "64c000000000000000000002";
  f.repository.findAuthorizedDocuments = jest.fn(async () => [{ id: docId, title: "A" }, { id: otherId, title: "B" }]);
  const result = await f.planner.resolve({ question: "Tóm tắt", filters: { document_ids: [docId, otherId] } }, user, null);
  expect(result.interpretationRoute).toBeUndefined();
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
});

test("the fast path cannot retain a source whose access is revoked during its checks", async () => {
  const f = fixture([], {});
  f.repository.findAuthorizedDocuments = jest.fn().mockResolvedValueOnce([{ id: docId, title: "A" }]).mockResolvedValue([]);
  const result = await f.planner.resolve({ question: "Tóm tắt tài liệu này", filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toBeTruthy();
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("fast summaries resolve the same source again after a completed summary", async () => {
  const prior = { ...base, conversation_context: { ...base.conversation_context!, summary_task: { document_ids: [docId], format: "prose" as const } } };
  const f = fixture([prior], {});
  const input = { session_id: "session", filters: { document_ids: [docId] } };
  const duplicate = await f.planner.resolve({ ...input, question: "Tóm tắt tài liệu này" }, user, null);
  expect(duplicate).toMatchObject({ action: "summarize_documents", filters: { document_ids: [docId] } });
  const regenerate = await f.planner.resolve({ ...input, question: "Tóm tắt lại tài liệu này" }, user, null);
  expect(regenerate).toMatchObject({ action: "summarize_documents", filters: { document_ids: [docId] } });
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("explicitly naming another document cannot escape the selected document scope", async () => {
  const f = fixture([], { action: "query_documents", question: "Tài liệu B", scope: "explicit", sources: ["B"] });
  const result = await f.planner.resolve({ question: "Tài liệu B nói gì?", filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toBeTruthy();
  expect(result.filters?.document_ids ?? []).not.toContain("64c000000000000000000002");
});

test("rechecks selected source access after model interpretation", async () => {
  const f = fixture([], { action: "query_documents", question: "Nội dung?", scope: "current" });
  f.llm.complete.mockImplementationOnce(async () => { f.repository.findAuthorizedDocuments = jest.fn(async () => []); return JSON.stringify({ action: "query_documents", question: "Nội dung?", scope: "current" }); });
  const result = await f.planner.resolve({ question: "Nội dung?", filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toBeTruthy();
});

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

test("a truncated plan cannot become a general answer or execute a document action", async () => {
  const f = fixture([], {});
  f.llm.complete.mockRejectedValueOnce(new LlmOutputLimitError("partial plan"));
  await expect(f.run()).rejects.toMatchObject({ statusCode: 503 });
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
});

test("revalidates the actor before sending history and propagates revoked authentication", async () => {
  const f = fixture([base], {});
  const planner = new SemanticConversationPlanner(f.llm, f.repository, f.chats, { turns: 3, chars: 6000, timeoutMs: 30, maxSources: 10 }, undefined, async () => { throw new ForbiddenError(); });
  await expect(planner.resolve({ question: "Hỏi tiếp", session_id: "session" }, user, null)).rejects.toBeInstanceOf(ForbiddenError);
  expect(f.llm.complete).not.toHaveBeenCalled();
});


test.each(['bạn hãy nói rõ hơn được không', 'nói rõ hơn', 'Giải thích kỹ hơn giúp tôi', 'chi tiết hơn'])('expands the last verified document topic without a model rewrite: %s', async question => {
  const topic = 'Trong giai đoạn 2, những kiểm định nào được áp dụng cho tệp tải lên?';
  const f = fixture([{ ...base, question: topic, conversation_context: { query: topic, document_ids: [docId] } }], {});
  const result = await f.planner.resolve({ question, session_id: 'session' }, user, null);
  expect(result.question).toContain(topic);
  expect(result.question).toContain('Giải thích chi tiết');
  expect(result.filters?.document_ids).toEqual([docId]);
  expect(result.understood?.summary).toBe(false);
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test.each(['owner', 'session', 'expired', 'revoked', 'stale'])('does not revive invalid history for elaboration: %s', async reason => {
  const row = { ...base, ...(reason === 'owner' ? { user_id: 'another' } : {}), ...(reason === 'session' ? { session_id: 'other' } : {}), ...(reason === 'expired' ? { expires_at: new Date(0) } : {}) };
  const f = fixture([row], { action: 'clarify', question: 'Nêu chủ đề cần hỏi', scope: 'none' }, reason !== 'revoked');
  if (reason === 'stale') jest.spyOn(f.repository, 'findAuthorizedDocuments').mockResolvedValue([{ id: docId, title: 'A', file_revision: 2, file_updated_at: new Date(Date.now()+1000) }]);
  const result = await f.planner.resolve({ question: 'bạn hãy nói rõ hơn được không', session_id: 'session' }, user, null);
  expect(result.clarification).toBeTruthy();
  expect(result.question).not.toContain('Giải thích chi tiết');
});


test('asks for the topic when a generic follow-up has no previous answer', async () => {
  const f = fixture([], {});
  const result = await f.planner.resolve({ question: 'bạn hãy nói rõ hơn được không', session_id: 'session', filters: { document_ids: [docId] } }, user, null);
  expect(result.clarification).toContain('làm rõ nội dung nào');
  expect(f.llm.complete).not.toHaveBeenCalled();
});


test.each(['tạo bảng giúp mình', 'viết lại thành đoạn văn', 'bạn có thể mô tả dài hơn được không'])('keeps the verified answer topic for presentation follow-ups: %s', async question => {
 const topic='Những đặc điểm nào của vách đá khiến lòng sông Đà trở nên hẹp và thiếu ánh mặt trời?';
 const f=fixture([{...base, question:topic, conversation_context:{query:topic,document_ids:[docId]}}],{});
 const result=await f.planner.resolve({question,session_id:'session'},user,null);
 expect(result.question).toContain(topic);
 expect(result.understood?.summary).toBe(false);
 expect(result.filters?.document_ids).toEqual([docId]);
 expect(f.llm.complete).not.toHaveBeenCalled();
});
test.each(['revoked','stale','scope','missing'])('format changes cannot reuse unavailable or different sources: %s', async reason => {
 const f=fixture(reason==='missing'?[]:[base],{},reason!=='revoked');
 if(reason==='stale')jest.spyOn(f.repository,'findAuthorizedDocuments').mockResolvedValue([{id:docId,title:'A',file_revision:2,file_updated_at:new Date(Date.now()+1000)}]);
 const result=await f.planner.resolve({question:'tạo bảng giúp mình',session_id:'session',...(reason==='scope'?{filters:{document_ids:['other-id']}}:{})},user,null);
 expect(result.clarification).toBeTruthy();
 expect(f.llm.complete).not.toHaveBeenCalled();
});


test('includes the prior answer to resolve its second point without treating it as a second document',async()=>{
 const prior={...base,question:'Quy trình kiểm định tệp gồm những bước nào?',answer:'1. Tiếp nhận tệp.\n2. Kiểm tra metadata, MIME và dung lượng.'};
 const f=fixture([prior],{action:'query_documents',question:'Giải thích kiểm tra metadata, MIME và dung lượng khi tải tệp',scope:'current',sources:[]});
 const result=await f.planner.resolve({question:'Giải thích ý thứ hai trong câu trả lời vừa rồi',session_id:'session'},user,null);
 const input=JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt);
 expect(input.history.at(-1).answer).toBe(prior.answer);
 expect(result.filters?.document_ids).toEqual([docId]);expect(result.question).toContain('metadata');expect(result.understood?.summary).toBe(false);
});
test('packs the most recent long answer and labels truncation within the shared state/history budget',async()=>{
 const f=fixture([{...base,answer:'1. Nhận tệp. 2. Kiểm tra MIME. '+ 'dài '.repeat(1000)}],{action:'query_documents',question:'Kiểm tra MIME của tệp',scope:'current',sources:[]},true,600);
 await f.planner.resolve({question:'Giải thích ý thứ hai',session_id:'session'},user,null);
 const input=JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt);
 expect(input.history).toHaveLength(1);expect(input.history[0].answer_truncated).toBe(true);expect(input.history[0].answer).toContain('Kiểm tra MIME');
 expect(JSON.stringify(input.history).length+JSON.stringify({state:input.state,selected_documents:input.selected_documents}).length).toBeLessThanOrEqual(600);
});
test('never sends answers from failed, no-context, or catalog turns',async()=>{
 const rows=['FAILED','NO_CONTEXT','CATALOG'].map((status,index)=>({...base,status:status as 'FAILED'|'NO_CONTEXT'|'CATALOG',question:'Câu '+index,answer:'DO_NOT_SEND_'+status}));
 const f=fixture(rows,{action:'clarify',question:'Cần làm rõ',scope:'none'});
 await f.planner.resolve({question:'Giải thích ý thứ hai',session_id:'session'},user,null);
 expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toContain('DO_NOT_SEND_');
});
test('rechecks changed historical files after assembling answers and before sending the prompt',async()=>{
 const f=fixture([base],{});let calls=0;
 jest.spyOn(f.repository,'findAuthorizedDocuments').mockImplementation(async()=>[{id:docId,title:'A',file_revision:0,...(++calls>1?{file_updated_at:new Date(Date.now()+1000)}:{})}]);
 const result=await f.planner.resolve({question:'Giải thích ý thứ hai',session_id:'session'},user,null);
 expect(result.clarification).toBeTruthy();expect(f.llm.complete).not.toHaveBeenCalled();
});


test('uses at most the configured five newest turns, in chronological prompt order',async()=>{
 const rows=Array.from({length:7},(_,index)=>({...base,question:'Câu hỏi '+index,answer:'Trả lời '+index,created_at:new Date(Date.now()-index*1000)}));
 const f=fixture(rows,{action:'query_documents',question:'Nội dung liên quan',scope:'current',sources:[]});
 const planner=new SemanticConversationPlanner(f.llm,f.repository,f.chats,{turns:5,chars:6000,timeoutMs:1000,maxSources:10});
 await planner.resolve({question:'Giải thích ý thứ hai',session_id:'session'},user,null);
 const history=JSON.parse(f.llm.complete.mock.calls[0]![0].userPrompt).history;
 expect(history.map((entry:{question:string})=>entry.question)).toEqual(['Câu hỏi 4','Câu hỏi 3','Câu hỏi 2','Câu hỏi 1','Câu hỏi 0']);
 expect(history.every((entry:{answer?:string})=>entry.answer)).toBe(true);
});
