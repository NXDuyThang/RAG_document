import request from "supertest";
import { ragFixture } from "../helpers/ragFixture";

const plan = (action: string, extra: object = {}) => ["answer_general", "count_accounts", "clarify", "unsupported"].includes(action)
  ? ({ action, question: "Yêu cầu độc lập", scope: "none", ...(action === "count_accounts" ? { account_status: null, account_role: null } : {}), ...extra })
  : ({ action, question: "Yêu cầu độc lập", scope: "all", sources: [], ...(["list_documents", "count_documents"].includes(action) ? { category: null, department: null, uploader: null, file_type: null, shared: null } : {}), ...extra });
async function fixture(plans: unknown[], plannerEnabled = true) {
  const f = await ragFixture(100, true, plannerEnabled);
  f.repository.documents[1]!.title = "baocao";
  f.llm.complete.mockImplementation(async (input) => {
    if (input.systemPrompt.startsWith("Bạn diễn giải")) return typeof plans[0] === "string" ? String(plans.shift()) : JSON.stringify(plans.shift());
    if (input.systemPrompt.startsWith("Trả lời tự nhiên")) return JSON.stringify({ status: "ANSWERED", answer: "Giải thích kiến thức phổ thông." });
    const chunks = [...input.userPrompt.matchAll(/\[(C\d+)\]\nDOCUMENT_ID: [^\n]+\nCODE: [^\n]*\nTITLE: ([^\n]+)/gu)];
    const text = chunks.map((match) => `${match[2]}: nội dung kiểm thử`);
    const answer = input.systemPrompt.includes("Bắt buộc trình bày bảng") ? `| Tài liệu | Nội dung |\n| --- | --- |\n${text.map((line) => `| ${line} | Tóm tắt |`).join("\n")}` : text.join("\n");
    return JSON.stringify({ status: "COMPLETED", answer, citation_keys: chunks.map((match) => match[1]) });
  });
  const ask = (question: string, token = f.userBToken, filters?: object) => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question, session_id: "semantic-session", ...(filters ? { filters } : {}) });
  return { ...f, ask };
}

test("executes a model interpretation of a paraphrased multi-source table request", async () => {
  const f = await fixture([plan("summarize_documents", { scope: "explicit", sources: ["PUB.01", "báo cáo"], format: "table", source_count: 2 })]);
  const question = "Mình cần bản gọn nhất của PUB.01 và báo cáo, đặt cạnh nhau thành bảng nhé";
  const result = await f.ask(question);
  expect(result.body.data.status).toBe("COMPLETED");
  expect(result.body.data.citations.map((item: { document_id: string }) => item.document_id)).toEqual(f.repository.documents.map((doc) => doc.id));
  expect(f.llm.complete.mock.calls[0]![0]).toMatchObject({ responseFormat: "json", responseSchema: expect.any(Object) });
  expect(f.llm.complete).toHaveBeenCalledTimes(2);
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
  expect(f.chats.records.at(-1)?.question).toBe(question);
});

test("provides pending task/history to the model and resumes from source codes", async () => {
  const f = await fixture([plan("clarify", { scope: "none" }), plan("summarize_documents", { scope: "explicit", sources: ["PUB.01", "PB.02"], source_count: 2 })]);
  expect((await f.ask("Giúp mình làm bản ngắn cho hai tài liệu vừa nhắc")).body.data.status).toBe("NO_CONTEXT");
  expect(f.chats.records.at(-1)?.conversation_context?.pending_action?.kind).toBe("semantic_request");
  const result = await f.ask("PUB.01, PB.02");
  expect(result.body.data.status).toBe("COMPLETED");
  const input = JSON.parse(f.llm.complete.mock.calls[1]![0].userPrompt);
  expect(input.state.pending_action.kind).toBe("semantic_request");
  expect(input.history[0].question).toContain("hai tài liệu");
  expect(f.chats.records.at(-1)?.conversation_context?.pending_action).toBeUndefined();
});

test("passes a long natural request to generation without using it as the retrieval query", async () => {
  const retrievalQuestion = "Thời hạn nộp hồ sơ là bao lâu?";
  const f = await fixture([plan("query_documents", { scope: "current", question: retrievalQuestion })]);
  const question = `${"Mình đang hướng dẫn một đồng nghiệp mới. ".repeat(90)} Giải thích thời hạn nộp hồ sơ, dùng giọng thân thiện và chia thành vài ý.`;
  const id = f.repository.documents[0]!.id;
  expect(question.length).toBeGreaterThan(3000);

  const response = await f.ask(question, f.userAToken, { document_ids: [id] });

  expect(response.status).toBe(200);
  expect(response.body.data).toMatchObject({ status: "COMPLETED", citations: [expect.objectContaining({ document_id: id })] });
  expect(f.embeddings.embedBatch).toHaveBeenCalledWith([retrievalQuestion]);
  const model = f.llm.complete.mock.calls.at(-1)![0];
  expect(model.userPrompt).toContain(`ORIGINAL_REQUEST:\n${JSON.stringify(question)}`);
  expect(model.userPrompt).not.toContain("Nội dung tuyệt mật");
  expect(f.chats.records.at(-1)?.question).toBe(question);
});

test.each([
  plan("clarify"),
  plan("answer_general"),
  plan("query_documents", { scope: "explicit", sources: ["phiếu BG451"], question: "Nội dung phiếu BG451" }),
])("answers inside the open document even when interpretation asks for a source or invents a source %#", async (interpretation) => {
  const f = await fixture([interpretation]);
  const id = f.repository.documents[0]!.id;
  const response = await f.ask("Sau khi gửi phiếu BG451 thì ai xác nhận?", f.userBToken, { document_ids: [id] });
  expect(response.status).toBe(200);
  expect(response.body.data.status).toBe("COMPLETED");
  expect(response.body.data.citations.map((citation: { document_id: string }) => citation.document_id)).toEqual([id]);
  expect(f.repository.candidateCalls.every(ids => ids.length === 1 && ids[0] === id)).toBe(true);
  expect(f.llm.complete.mock.calls.at(-1)?.[0].userPrompt).toContain("Sau khi gửi phiếu BG451 thì ai xác nhận?");
});

test.each(["KHONG-TON-TAI", "PB.02"])("asks once, reports a source it cannot read without disclosing it, then accepts a corrected code (%s)", async (code) => {
  const f = await fixture([]);
  const first = await f.ask("Tóm tắt tài liệu", f.userAToken);
  expect(first.body.data).toMatchObject({ status: "NO_CONTEXT", answer: expect.stringContaining("Bạn muốn tóm tắt tài liệu nào?") });
  const missing = await f.ask(code, f.userAToken);
  expect(missing.body.data).toMatchObject({ status: "NO_CONTEXT", answer: expect.stringContaining("chưa tìm thấy đủ tài liệu"), citations: [] });
  expect(missing.body.data.answer).not.toContain("baocao");
  expect(f.llm.complete).not.toHaveBeenCalled();
  const success = await f.ask("PUB.01", f.userAToken);
  expect(success.body.data.status).toBe("COMPLETED");
  expect(f.chats.records.at(-1)?.conversation_context?.pending_action).toBeUndefined();
});

test("interprets a new question instead of treating its text as a source for a pending summary", async () => {
  const f = await fixture([plan("query_documents", { question: "Ai xác nhận lệnh chi?" })]);
  await f.ask("Tóm tắt tài liệu");
  const response = await f.ask("Ai xác nhận lệnh chi?");
  expect(response.body.data.status).toBe("COMPLETED");
  expect(f.chats.records.at(-1)?.conversation_context?.pending_action).toBeUndefined();
});

test("retains list order and narrows a following request to the second real document", async () => {
  const f = await fixture([plan("list_documents", { category: "Quy trình" }), plan("query_documents", { scope: "listed", positions: [2], question: "Giải thích nội dung của tài liệu thứ hai" })]);
  const list = await f.ask("Các bản trong danh mục Quy trình, đưa danh sách giúp mình");
  expect(list.body.data.documents).toHaveLength(2);
  const result = await f.ask("Giải thích bản thứ hai nhé");
  expect(result.body.data.citations.map((item: { document_id: string }) => item.document_id)).toEqual([f.repository.documents[1]!.id]);
  expect(f.repository.candidateCalls.every((ids) => ids.length === 1 && ids[0] === f.repository.documents[1]!.id)).toBe(true);
});

test("counts accounts through the existing guarded repository rather than model-generated numbers", async () => {
  const f = await fixture([plan("count_accounts", { scope: "none", account_status: "ACTIVE", account_role: "ADMIN" }), plan("count_accounts", { scope: "none" })]);
  const result = await f.ask("Cho mình thống kê quản trị viên còn hoạt động", f.adminToken);
  expect(result.body.data).toMatchObject({ status: "CATALOG", answer: "Hệ thống có 1 tài khoản Admin đang hoạt động.", citations: [] });
  expect((await f.ask("Thống kê người dùng cho mình", f.userAToken)).status).toBe(403);
  expect(f.llm.complete).toHaveBeenCalledTimes(2); // Interpretation only, no answer generation.
});

test.each(["not-json", plan("execute_shell"), { ...plan("query_documents"), filters: { access_level: "ADMIN" } }])("rejects malformed or arbitrary tool plans %#", async (output) => {
  const f = await fixture([output]);
  expect((await f.ask("Giúp mình tra cứu nội dung")).body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
});

test.each(["PB.02", "MISSING.99", "64c000000000000000000002"])("does not resolve forbidden, missing or invented database IDs as source labels: %s", async (source) => {
  const f = await fixture([plan("summarize_documents", { scope: "explicit", sources: [source] })]);
  const result = await f.ask("Làm bản tóm gọn cho mình", f.userAToken);
  expect(result.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(JSON.stringify(result.body)).not.toMatch(/baocao|Nội dung tuyệt mật/u);
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
});

test("summarizes only the selected source when the model invents another source", async () => {
  const f = await fixture([plan("summarize_documents", { scope: "explicit", sources: ["PB.02"] })]);
  const id = f.repository.documents[0]!.id;
  const result = await f.ask("Mình cần bản gọn", f.userBToken, { document_ids: [id] });
  expect(result.body.data.status).toBe("COMPLETED");
  expect(result.body.data.citations.map((item: { document_id: string }) => item.document_id)).toEqual([id]);
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
});

test("cannot reinterpret an internal account request or a bare code list as general knowledge", async () => {
  const f = await fixture([plan("answer_general", { scope: "none" })]);
  expect((await f.ask("Có bao nhiêu tài khoản trong hệ thống?")).status).toBe(403);
  expect(f.llm.complete).not.toHaveBeenCalled();
  expect((await f.ask("NLDSD, ND367, TCTTB")).body.data.status).toBe("NO_CONTEXT");
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
});

test("requires authentication and refuses plans injected into the public request", async () => {
  const f = await fixture([]);
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "test" })).status).toBe(401);
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userBToken}`).send({ question: "test", plan: plan("count_accounts") })).status).toBe(400);
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("rechecks source readiness after interpretation before loading any text", async () => {
  const f = await fixture([]);
  f.llm.complete.mockImplementationOnce(async () => { f.repository.documents[1]!.status = "FAILED"; return JSON.stringify(plan("query_documents", { scope: "explicit", sources: ["PB.02"] })); });
  expect((await f.ask("Đọc bản báo cáo giúp mình")).body.data.status).toBe("NO_CONTEXT");
  expect(f.repository.candidateCalls).toHaveLength(0);
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
});

test("persists interpretation provenance without changing the newly selected current source", async () => {
  const f = await fixture([plan("query_documents", { scope: "explicit", sources: ["PB.02"], question: "Đối chiếu ý đã nói với nội dung báo cáo" })]);
  expect((await f.ask("Tóm tắt PUB.01")).body.data.status).toBe("COMPLETED");
  expect((await f.ask("Còn trong báo cáo thì sao?")).body.data.status).toBe("COMPLETED");
  const row = f.chats.records.at(-1)!;
  expect(row.answer_document_ids?.sort()).toEqual(f.repository.documents.map((doc) => doc.id).sort());
  expect(row.conversation_context?.document_ids).toEqual([f.repository.documents[1]!.id]);
});

test("suppresses an answer if a historical source loses access during generation", async () => {
  const f = await fixture([plan("query_documents", { scope: "explicit", sources: ["PB.02"] })]);
  await f.ask("Tóm tắt PUB.01");
  const original = f.llm.complete.getMockImplementation()!;
  f.llm.complete.mockImplementation(async (input) => {
    const answer = await original(input);
    if (!input.systemPrompt.startsWith("Bạn diễn giải")) f.repository.documents[0]!.status = "FAILED";
    return answer;
  });
  const result = await f.ask("Còn báo cáo thì sao?");
  expect(result.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(result.body.data.answer).not.toContain("nội dung kiểm thử");
});

test("cannot explain a known internal code through general knowledge even when it has no numeric delimiter", async () => {
  const f = await fixture([plan("answer_general", { scope: "none" })]);
  f.repository.documents[0]!.document_code = "NLDSD";
  expect((await f.ask("NLDSD là gì?")).body.data.status).toBe("NO_CONTEXT");
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
});

test.each(["PUB.01", "PB.02"])("validates redundant current-source labels against the actual binding: %s", async (source) => {
  const f = await fixture([plan("query_documents", { scope: "current", sources: [source] })]);
  await f.ask("Tóm tắt PUB.01");
  const response = await f.ask("Nói rõ hơn về tài liệu đang chọn");
  expect(response.body.data.status).toBe(source === "PUB.01" ? "COMPLETED" : "NO_CONTEXT");
  if (source === "PUB.01") expect(response.body.data.citations[0].document_id).toBe(f.repository.documents[0]!.id);
});

test("does not let the model invent an existing source that was never mentioned", async () => {
  const f = await fixture([plan("query_documents", { scope: "explicit", sources: ["PUB.01"] })]);
  expect((await f.ask("Giải thích thêm giúp mình")).body.data.status).toBe("NO_CONTEXT");
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
});


test('elaboration retrieves the prior topic again and keeps one session across repeated follow-ups', async () => {
  const topic = 'Trong giai đoạn 2, những kiểm định nào được áp dụng cho tệp tải lên?';
  const f = await fixture([plan('query_documents', { question: topic, scope: 'current' })]);
  const id = f.repository.documents[0]!.id;
  expect((await f.ask(topic, f.userBToken, { document_ids: [id] })).body.data.status).toBe('COMPLETED');
  f.llm.complete.mockClear();
  for (const question of ['bạn hãy nói rõ hơn được không', 'chi tiết hơn']) {
    const response = await f.ask(question);
    expect(response.body.data).toMatchObject({ status: 'COMPLETED', session_id: 'semantic-session' });
    expect(response.body.data.citations[0].document_id).toBe(id);
    const record = f.chats.records.at(-1)!;
    expect(record.question).toBe(question);
    expect(record.conversation_context?.query).toContain(topic);
  }
  expect(f.llm.complete).toHaveBeenCalledTimes(2); // Generation only; no planner for generic elaboration.
  for (const [input] of f.llm.complete.mock.calls) expect(input.userPrompt).toContain(topic);
});


test.each([true, false])('description to table to prose retains the cliff topic, citations and session (planner=%s)',async plannerEnabled=>{
 const topic='Những đặc điểm nào của vách đá khiến lòng sông Đà trở nên hẹp và thiếu ánh mặt trời?';
 const f=await fixture([plan('query_documents',{question:topic,scope:'current'})], plannerEnabled);const id=f.repository.documents[0]!.id;
 expect((await f.ask(topic,f.userBToken,{document_ids:[id]})).body.data.status).toBe('COMPLETED');
 f.llm.complete.mockClear();
 for(const question of ['bạn có thể mô tả dài hơn được không','tạo bảng giúp mình','viết lại thành đoạn văn','tạo bảng giúp mình']){
  const response=await f.ask(question);
  expect(response.body.data).toMatchObject({status:'COMPLETED',session_id:'semantic-session'});
  expect(response.body.data.citations[0].document_id).toBe(id);
  if(question.includes('bảng'))expect(response.body.data.answer).toContain('|');
  else expect(response.body.data.answer).not.toContain('|');
  const row=f.chats.records.at(-1)!;
  expect(row.question).toBe(question);expect(row.conversation_context?.query).toContain(topic);
 }
 expect(f.llm.complete).toHaveBeenCalledTimes(4);
 for(const [input] of f.llm.complete.mock.calls){expect(input.userPrompt).toContain(topic);expect(input.systemPrompt).not.toContain('Chỉ có một tài liệu: bắt buộc tóm tắt');}
});

test('retries prose returned for an explicit table transformation with the same topic and sources',async()=>{
 const topic='Vách đá chẹt lòng sông Đà như thế nào?';
 const f=await fixture([plan('query_documents',{question:topic,scope:'current'})]);const id=f.repository.documents[0]!.id;
 await f.ask(topic,f.userBToken,{document_ids:[id]});f.llm.complete.mockClear();
 f.llm.complete.mockResolvedValueOnce(JSON.stringify({status:'COMPLETED',answer:'Vách đá dựng đứng và che ánh sáng.',citation_keys:['C1']}));
 const response=await f.ask('tạo bảng giúp mình');
 expect(response.body.data.status).toBe('COMPLETED');expect(response.body.data.answer).toContain('|');
 expect(f.llm.complete).toHaveBeenCalledTimes(2);
 for(const [input] of f.llm.complete.mock.calls)expect(input.userPrompt).toContain(topic);
});
