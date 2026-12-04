import request from "supertest";
import { ragFixture } from "../helpers/ragFixture";

const plan = (action: string, extra: object = {}) => ["answer_general", "count_accounts", "clarify", "unsupported"].includes(action)
  ? ({ action, question: "Yêu cầu độc lập", scope: "none", ...(action === "count_accounts" ? { account_status: null, account_role: null } : {}), ...extra })
  : ({ action, question: "Yêu cầu độc lập", scope: "all", sources: [], ...(["list_documents", "count_documents"].includes(action) ? { category: null, department: null, uploader: null, file_type: null, shared: null } : {}), ...extra });
async function fixture(plans: unknown[]) {
  const f = await ragFixture(100, true, true);
  f.repository.documents[1]!.title = "baocao";
  f.llm.complete.mockImplementation(async (input) => {
    if (input.systemPrompt.startsWith("Bạn diễn giải")) return typeof plans[0] === "string" ? String(plans.shift()) : JSON.stringify(plans.shift());
    if (input.systemPrompt.startsWith("Trả lời ngắn gọn")) return JSON.stringify({ status: "ANSWERED", answer: "Giải thích kiến thức phổ thông." });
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

test("preserves caller filters even when the model requests a source outside them", async () => {
  const f = await fixture([plan("summarize_documents", { scope: "explicit", sources: ["PB.02"] })]);
  const result = await f.ask("Mình cần bản gọn", f.userBToken, { document_ids: [f.repository.documents[0]!.id] });
  expect(result.body.data.status).toBe("NO_CONTEXT");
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
