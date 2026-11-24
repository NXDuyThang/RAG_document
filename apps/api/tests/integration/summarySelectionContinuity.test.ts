import request from "supertest";
jest.mock("../../src/config/env", () => { const actual = jest.requireActual("../../src/config/env"); return { ...actual, env: { ...actual.env, RAG_TOP_K: 6 } }; });
import { ragFixture } from "../helpers/ragFixture";

const titles = ["Người lái đò sông đà", "Nghị định 367", "Testcase", "Trò chơi lật thẻ bài", "test", "AI", "Phiếu đánh giá", "baocao", "Englishday1-day16"];
const codes = ["NLDSD", "ND367", "TC", "TCTTB", "TEST", "USG", "PDG", "BCTN", "ENG"];
const names = titles.slice(0, 4).join(", ");
async function fixture() {
  const f = await ragFixture(100, false, true);
  for (let i = 0; i < titles.length; i += 1) {
    if (!f.repository.documents[i]) {
      const id = `64c${String(i + 1).padStart(21, "0")}`;
      f.repository.documents.push({ ...f.repository.documents[0]!, id });
      f.repository.chunks.push({ ...f.repository.chunks[0]!, key: `64e${String(i + 1).padStart(21, "0")}`, document_id: id, content: `Nội dung mẫu riêng của ${titles[i]}.` });
    }
    f.repository.documents[i]!.title = titles[i]!; f.repository.documents[i]!.document_code = codes[i]!;
  }
  let failAnswer = false;
  f.llm.complete.mockImplementation(async (input) => {
    if (input.systemPrompt.startsWith("Bạn diễn giải")) return JSON.stringify({ action: "clarify", question: "Chưa rõ", scope: "none" });
    if (failAnswer) { failAnswer = false; throw new Error("Model failure"); }
    const chunks = [...input.userPrompt.matchAll(/\[(C\d+)\]\nDOCUMENT_ID: [^\n]+\nCODE: [^\n]*\nTITLE: ([^\n]+)/gu)];
    return JSON.stringify({ status: "COMPLETED", answer: `| Tài liệu | Tóm tắt |\n| --- | --- |\n${chunks.map((chunk) => `| ${chunk[2]} | Nội dung mẫu |`).join("\n")}`, citation_keys: chunks.map((chunk) => chunk[1]) });
  });
  const ask = (question: string) => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userBToken}`).send({ question, session_id: "nine-documents" });
  const plannerCalls = () => f.llm.complete.mock.calls.filter(([input]) => input.systemPrompt.startsWith("Bạn diễn giải"));
  return { ...f, ask, plannerCalls, failNextAnswer: () => { failAnswer = true; } };
}

test("lists the full authorized catalogue without inheriting the previous selection", async () => {
  const f = await fixture();
  for (const question of ["liệt kê các tài liệu", "liệt kê tất cả các tài liệu trong hệ thống"]) {
    const result = await f.ask(question);
    expect(result.body.data).toMatchObject({ status: "CATALOG", total_documents: 9 });
    expect(result.body.data.documents.map((doc: { document_code: string }) => doc.document_code)).toEqual(codes);
  }
  expect(f.plannerCalls()).toHaveLength(0);
});

test("selects a range from the frozen list and preserves it after switching the active summary", async () => {
  const f = await fixture();
  await f.ask("liệt kê tất cả các tài liệu trong hệ thống");
  for (const [from, to] of [[1, 4], [5, 8]]) {
    const result = await f.ask(`tạo bảng tóm tắt tài liệu từ số ${from} đến số ${to}`);
    expect(result.body.data.status).toBe("COMPLETED");
    expect(result.body.data.citations.map((item: { document_id: string }) => item.document_id)).toEqual(f.repository.documents.slice(from! - 1, to).map((doc) => doc.id));
    expect(f.chats.records.at(-1)?.conversation_context?.listed_document_ids).toEqual(f.repository.documents.map((doc) => doc.id));
  }
  expect(f.plannerCalls()).toHaveLength(0);
});

test("warns consistently for repeated bare or explicit source selections after a completed summary", async () => {
  const f = await fixture();
  await f.ask("liệt kê các tài liệu");
  expect((await f.ask("tạo bảng tóm tắt tài liệu từ số 1 đến số 4")).body.data.status).toBe("COMPLETED");
  const calls = f.llm.complete.mock.calls.length;
  for (const question of [names, names, `tóm tắt ${names}`, `tài liệu ${names}`]) {
    const result = await f.ask(question);
    expect(result.body.data.status).toBe("CONVERSATION");
    expect(result.body.data.answer).toContain("đã có bản tóm tắt");
    expect(f.llm.complete).toHaveBeenCalledTimes(calls);
  }
  expect((await f.ask(`tóm tắt lại ${names}`)).body.data.status).toBe("COMPLETED");
  expect(f.llm.complete).toHaveBeenCalledTimes(calls + 1);
});

test("retains the exact summary task after generation fails so a name-only retry does not change intent", async () => {
  const f = await fixture();
  await f.ask("liệt kê các tài liệu");
  f.failNextAnswer();
  expect((await f.ask("tạo bảng tóm tắt tài liệu từ số 1 đến số 4")).status).toBe(503);
  expect(f.chats.records.at(-1)).toMatchObject({ status: "FAILED", conversation_context: { pending_action: { kind: "document_summary", format: "table", source_count: 4 } } });
  const retried = await f.ask(names);
  expect(retried.body.data.status).toBe("COMPLETED");
  expect(retried.body.data.citations).toHaveLength(4);
  expect(f.plannerCalls()).toHaveLength(0);
});

test.each(["từ số 4 đến số 1", "từ số 1 đến số 99"])("does not guess or renumber an invalid list range: %s", async (range) => {
  const f = await fixture();
  await f.ask("liệt kê các tài liệu");
  expect((await f.ask(`tạo bảng tóm tắt tài liệu ${range}`)).body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(f.plannerCalls()).toHaveLength(0);
});

test("does not renumber a stored list when one listed document loses permission/readiness", async () => {
  const f = await fixture();
  await f.ask("liệt kê các tài liệu");
  f.repository.documents[1]!.status = "FAILED";
  const result = await f.ask("tạo bảng tóm tắt tài liệu từ số 1 đến số 4");
  expect(result.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(f.llm.complete.mock.calls.filter(([input]) => !input.systemPrompt.startsWith("Bạn diễn giải"))).toHaveLength(0);
});

test("does not expose catalogue entries without authentication or widen explicit caller filters", async () => {
  const f = await fixture();
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "liệt kê các tài liệu" })).status).toBe(401);
  const result = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userAToken}`).send({ question: "liệt kê các tài liệu" });
  expect(result.body.data.total_documents).toBe(8);
  expect(JSON.stringify(result.body)).not.toContain("ND367");
  const scoped = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userBToken}`).send({ question: "liệt kê tất cả các tài liệu trong hệ thống", filters: { document_ids: [f.repository.documents[0]!.id] } });
  expect(scoped.body.data.total_documents).toBe(1);
});
