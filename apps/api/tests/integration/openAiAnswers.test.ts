import request from "supertest";
import { ragFixture } from "../helpers/ragFixture";
import { OpenAiLlmProvider } from "../../src/infrastructure/openai/OpenAiLlmProvider";

const original = global.fetch;
const answer = "Thời hạn là năm ngày làm việc.";
const apiResponse = (citation = "C1") => ({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify({ status: "COMPLETED", answer, citation_keys: [citation] }) }] }], usage: { input_tokens: 30, output_tokens: 15 } });
afterEach(() => { global.fetch = original; });
async function fixture() {
  const api = jest.fn(async () => new Response(JSON.stringify(apiResponse()))); global.fetch = api;
  const f = await ragFixture(100, false, true, undefined, { llm: new OpenAiLlmProvider("fake-test-key", "remote-configured"), provider: "openai", model: "remote-configured", timeoutMs: 1000, maxOutputTokens: 2048 });
  const ask = (id = f.repository.documents[0]!.id) => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userAToken}`).send({ question: "Tóm tắt tài liệu này", session_id: "api-answer-session", filters: { document_ids: [id] } });
  return { ...f, api, ask };
}
test("answers a scoped summary through OpenAI and persists accurate generator identity", async () => {
  const f = await fixture(); const response = await f.ask();
  expect(response.status).toBe(200);
  expect(response.body.data).toMatchObject({ status: "COMPLETED", answer });
  expect(response.body.data.citations).toHaveLength(1);
  expect(f.api).toHaveBeenCalledTimes(1);
  const [url, options] = f.api.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.openai.com/v1/responses");
  const body = JSON.parse(String(options.body));
  expect(body).toMatchObject({ model: "remote-configured", store: false, max_output_tokens: 2048 });
  expect(body.input[1].content).toContain(f.repository.chunks[0]!.content);
  expect(body.input[1].content).not.toContain("Nội dung tuyệt mật");
  expect(f.chats.records.at(-1)).toMatchObject({ llm_provider: "openai", llm_model: "remote-configured" });
  expect(f.llm.complete).not.toHaveBeenCalled();
});
test.each(["64c000000000000000000002", "64c000000000000000000099"])("never sends inaccessible or nonexistent source %s to OpenAI", async (id) => {
  const f = await fixture();
  expect((await f.ask(id)).status).toBe(200);
  expect(f.api).not.toHaveBeenCalled(); expect(f.llm.complete).not.toHaveBeenCalled();
});
test("invalid input and missing JWT do not call API", async () => {
  const f = await fixture();
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "test" })).status).toBe(401);
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userAToken}`).send({ question: "" })).status).toBe(400);
  expect(f.api).not.toHaveBeenCalled();
});
test.each([401, 429, 500])("handles upstream %s without using Ollama or leaking API errors", async (status) => {
  const f = await fixture(); f.api.mockImplementation(async () => new Response("PRIVATE_KEY_AND_PROMPT", { status }));
  const response = await f.ask();
  expect(response.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(response.body)).not.toMatch(/PRIVATE|fake-test-key/u);
  expect(f.api).toHaveBeenCalledTimes(1); expect(f.llm.complete).not.toHaveBeenCalled();
});
test("rechecks document readiness after remote completion before publishing", async () => {
  const f = await fixture();
  f.api.mockImplementation(async () => { f.repository.documents[0]!.status = "FAILED"; return new Response(JSON.stringify(apiResponse())); });
  const response = await f.ask();
  expect(response.status).toBe(200);
  expect(JSON.stringify(response.body)).not.toContain(answer);
  expect(response.body.data.citations).toEqual([]);
});
test("does not publish invented citations and bounds existing validation retries", async () => {
  const f = await fixture(); f.api.mockImplementation(async () => new Response(JSON.stringify(apiResponse("SECRET_CITATION"))));
  const response = await f.ask();
  expect(response.status).toBeGreaterThanOrEqual(400);
  expect(JSON.stringify(response.body)).not.toContain("SECRET_CITATION");
  expect(f.api).toHaveBeenCalledTimes(2); expect(f.llm.complete).not.toHaveBeenCalled();
});
test("database-only questions skip remote generation", async () => {
  const f = await fixture();
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userAToken}`).send({ question: "Có bao nhiêu phòng ban trong hệ thống?" });
  expect(response.status).toBe(200); expect(f.api).not.toHaveBeenCalled(); expect(f.llm.complete).not.toHaveBeenCalled();
});

test("replacing the original during generation cannot publish an answer from the old version", async () => {
  const f = await fixture();
  f.api.mockImplementation(async () => {
    f.repository.documents[0] = { ...f.repository.documents[0]!, file_revision: 1, file_updated_at: new Date() };
    return new Response(JSON.stringify(apiResponse()));
  });
  const response = await f.ask();
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(response.body.data.citations).toEqual([]); expect(JSON.stringify(response.body)).not.toContain(answer);
});
