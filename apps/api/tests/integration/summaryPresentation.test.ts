import request from "supertest";
import { ragFixture } from "../helpers/ragFixture";

test.each([false, true])("uses prose for one source and a table for two, with internal labels absent from answer/history (planner=%s)", async (planner) => {
  const f = await ragFixture(100, false, planner);
  f.llm.complete.mockResolvedValueOnce(JSON.stringify({ status: "COMPLETED", answer: "Hồ sơ phải nộp trong năm ngày [C1].", citation_keys: ["C1"] }));
  const ask = (question: string, session: string) => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userBToken}`).send({ question, session_id: session });
  const one = await ask("tóm tắt tài liệu PUB.01", "one");
  expect(one.body.data).toMatchObject({ status: "COMPLETED", answer: "Hồ sơ phải nộp trong năm ngày.", citations: [expect.objectContaining({ document_id: f.repository.documents[0]!.id })] });
  expect(f.llm.complete.mock.calls[0]![0].systemPrompt).toContain("bắt buộc tóm tắt bằng đoạn văn");
  const names = f.repository.documents.map((doc) => doc.title);
  f.llm.complete.mockResolvedValueOnce(JSON.stringify({ status: "COMPLETED", answer: `| Tài liệu | Tóm tắt |\n| --- | --- |\n| ${names[0]} (C1) | Hồ sơ trong năm ngày [C1] |\n| C2 | Nội dung phòng B |`, citation_keys: ["C1", "C2"] }));
  const two = await ask("tóm tắt tài liệu PUB.01, PB.02", "two");
  expect(two.body.data.status).toBe("COMPLETED");
  expect(two.body.data.answer).toContain(`| ${names[1]} |`);
  expect(two.body.data.answer).not.toMatch(/\bC[12]\b/u);
  expect(two.body.data.citations).toHaveLength(2);
  expect(f.chats.records.at(-1)?.answer).toBe(two.body.data.answer);
  expect(f.chats.records.at(-1)?.conversation_context?.summary_task?.format).toBe("table");
});

test("repairs a model-produced list for a single document by requesting prose again", async () => {
  const f = await ragFixture(100, false, true);
  f.llm.complete.mockResolvedValueOnce(JSON.stringify({ status: "COMPLETED", answer: "- Hồ sơ trong năm ngày.", citation_keys: ["C1"] }))
    .mockResolvedValueOnce(JSON.stringify({ status: "COMPLETED", answer: "Hồ sơ phải nộp trong năm ngày.", citation_keys: ["C1"] }));
  const result = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userBToken}`).send({ question: "tóm tắt PUB.01" });
  expect(result.body.data.status).toBe("COMPLETED"); expect(f.llm.complete).toHaveBeenCalledTimes(2);
});
