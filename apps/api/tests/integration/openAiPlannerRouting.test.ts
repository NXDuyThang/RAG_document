import request from "supertest";
import { ragFixture } from "../helpers/ragFixture";
import type { LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";

async function fixture(includeHistoryAnswers = false) {
  const complete = jest.fn(async (_input: LlmRequest) => JSON.stringify({ action: "query_documents", question: "Thời hạn nộp hồ sơ", scope: "current", sources: [] }));
  const f = await ragFixture(100, false, true, { llm: { complete }, provider: "openai", model: "remote-test", timeoutMs: 1000, maxOutputTokens: 512, includeHistoryAnswers });
  const ask = (question: string, token = f.userAToken, ids = [f.repository.documents[0]!.id]) => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question, session_id: "remote-routing", filters: { document_ids: ids } });
  return { ...f, complete, ask };
}
test("remote planner receives authorized bindings, local provider receives evidence and generates the answer", async () => {
  const f = await fixture();
  const response = await f.ask("Hồ sơ trong tài liệu này phải nộp lúc nào?");
  expect(response.status).toBe(200);
  expect(f.complete).toHaveBeenCalledTimes(1);
  expect(f.complete.mock.calls[0]![0].userPrompt).not.toContain(f.repository.chunks[0]!.content);
  expect(f.complete.mock.calls[0]![0].userPrompt).not.toContain("Bí mật phòng B");
  expect(f.llm.complete).toHaveBeenCalled();
  expect(f.llm.complete.mock.calls[0]![0].userPrompt).toContain(f.repository.chunks[0]!.content);
});
test("obvious selected-document summaries and database requests skip remote interpretation", async () => {
  const f = await fixture();
  expect((await f.ask("Tóm tắt tài liệu này")).status).toBe(200);
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userAToken}`).send({ question: "Có bao nhiêu phòng ban trong hệ thống?" })).status).toBe(200);
  expect(f.complete).not.toHaveBeenCalled();
});
test("rejects unauthenticated and invalid requests before interpretation", async () => {
  const f = await fixture();
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "Hello" })).status).toBe(401);
  expect((await f.ask(" ")).status).toBe(400);
  expect(f.complete).not.toHaveBeenCalled();
});
test.each(["64c000000000000000000002", "64c000000000000000000099"])("does not send inaccessible or missing document %s", async (id) => {
  const f = await fixture();
  const response = await f.ask("Nội dung này yêu cầu gì?", f.userAToken, [id]);
  expect(response.status).toBe(200);
  expect(f.complete).not.toHaveBeenCalled();
  expect(f.llm.complete).not.toHaveBeenCalled();
  expect(JSON.stringify(response.body)).not.toContain("Bí mật phòng B");
});
test("failed remote calls do not fall back to an extra local planner call", async () => {
  const f = await fixture(); f.complete.mockRejectedValue(new Error("PRIVATE_API_KEY"));
  const response = await f.ask("Hồ sơ trong tài liệu này phải nộp lúc nào?");
  expect(response.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(response.body)).not.toContain("PRIVATE_API_KEY");
  expect(f.complete).toHaveBeenCalledTimes(1);
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("keeps the answer in the selected document when a remote plan proposes an unauthorized source", async () => {
  const f = await fixture();
  f.complete.mockResolvedValue(JSON.stringify({ action: "query_documents", question: "Nội dung", scope: "explicit", sources: ["PB.02"] }));
  const response = await f.ask("Giải thích nội dung giúp tôi");
  expect(response.status).toBe(200);
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toMatch(/PB\.02|Nội dung tuyệt mật/u);
  expect(f.repository.candidateCalls.every(ids => ids.length === 1 && ids[0] === f.repository.documents[0]!.id)).toBe(true);
  expect(JSON.stringify(response.body)).not.toContain("Nội dung tuyệt mật");
});

test("a repeated request cannot create a second session or disclose previous answers remotely", async () => {
  const f = await fixture();
  for (let turn = 0; turn < 2; turn += 1) expect((await f.ask("Hồ sơ trong tài liệu này phải nộp lúc nào?")).status).toBe(200);
  expect(new Set(f.chats.records.map((row) => row.session_id))).toEqual(new Set(["remote-routing"]));
  for (const [call] of f.complete.mock.calls) {
    expect(call.userPrompt).not.toContain("Thời hạn là năm ngày làm việc.");
    expect(JSON.parse(call.userPrompt).history.every((row: object) => !("answer" in row))).toBe(true);
  }
});


test('remote interpretation reads prior answers to resolve a point, while generation reuses current document evidence',async()=>{
 const f=await fixture(true);const topic='Những bước nào được thực hiện khi tải tệp lên?';
 f.repository.chunks[0]!.content='Giai đoạn hai kiểm tra metadata, kiểu MIME, định dạng và dung lượng tệp.';
 const previous='1. Tiếp nhận tệp.\n2. Kiểm tra metadata, kiểu MIME và dung lượng.';
 f.llm.complete.mockResolvedValueOnce(JSON.stringify({status:'COMPLETED',answer:previous,citation_keys:['C1']}));
 expect((await f.ask(topic)).body.data.status).toBe('COMPLETED');
 f.complete.mockClear();f.llm.complete.mockClear();
 f.complete.mockResolvedValueOnce(JSON.stringify({action:'query_documents',question:'Giải thích kiểm tra metadata, kiểu MIME và dung lượng khi tải tệp',scope:'current',sources:[]}));
 const response=await f.ask('Giải thích ý thứ hai trong câu trả lời vừa rồi');
 expect(response.body.data).toMatchObject({status:'COMPLETED',session_id:'remote-routing'});
 expect(JSON.parse(f.complete.mock.calls[0]![0].userPrompt).history.at(-1).answer).toBe(previous);
 const generation=f.llm.complete.mock.calls[0]![0];expect(generation.userPrompt).toContain('kiểm tra metadata');expect(generation.userPrompt).toContain(f.repository.chunks[0]!.content);
 expect(generation.userPrompt).not.toContain(previous); // History is not generation evidence.
 expect(response.body.data.citations[0].document_id).toBe(f.repository.documents[0]!.id);
});

test('a revoked historical source never reaches the remote interpreter with its previous answer',async()=>{
 const f=await fixture(true);await f.ask('Hồ sơ trong tài liệu này phải nộp lúc nào?');
 f.complete.mockClear();f.llm.complete.mockClear();f.repository.documents[0]!.status='FAILED';
 const response=await f.ask('Giải thích ý thứ hai');expect(response.body.data.status).toBe('NO_CONTEXT');
 expect(f.complete).not.toHaveBeenCalled();expect(f.llm.complete).not.toHaveBeenCalled();
});
