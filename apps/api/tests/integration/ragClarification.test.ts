import request from "supertest";
import { ragFixture } from "../helpers/ragFixture";

async function fixture() {
  const f = await ragFixture();
  f.repository.documents[0]!.title = "Người lái đò sông Đà";
  f.repository.documents[0]!.document_code = "NLDSD";
  f.repository.documents[1]!.title = "Nghị định 367";
  f.repository.documents[1]!.document_code = "ND367";
  f.repository.documents.push({ ...f.repository.documents[0]!, id: "64c000000000000000000003", title: "Trò chơi lật thẻ bài", document_code: "TCTTB" });
  f.repository.chunks.push({ ...f.repository.chunks[0]!, key: "64e000000000000000000003", document_id: f.repository.documents[2]!.id, content: "Trò chơi lật thẻ bài có các cặp hình và luật tìm cặp trùng nhau." });
  f.llm.complete.mockImplementation(async (input) => {
    const sources = [...input.userPrompt.matchAll(/\[(C\d+)\]\nDOCUMENT_ID: [^\n]+\nCODE: [^\n]*\nTITLE: ([^\n]+)/gu)];
    const answer = input.systemPrompt.includes("Bắt buộc trình bày bảng Markdown")
      ? `| Tài liệu | Tóm tắt |\n| --- | --- |\n${sources.map((match) => `| ${match[2]} | Nội dung kiểm thử. |`).join("\n")}`
      : sources.map((match) => `${match[2]}: Nội dung kiểm thử.`).join("\n");
    return JSON.stringify({ status: "COMPLETED", answer, citation_keys: sources.map((match) => match[1]) });
  });
  const ask = (question: string, token = f.userBToken, session = "source-clarification") => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question, session_id: session });
  return { ...f, ask };
}

const codes = "NLDSD, ND367, TCTTB";
const ambiguousRequest = "tóm tắt tài liệu người lái đò sông đà, nghị định chưa rõ, trò chơi lật thẻ bài cho tôi";

test("summarizes the exact three-title request including the polite suffix", async () => {
  const f = await fixture();
  const result = await f.ask("tóm tắt tài liệu người lái đò sông đà, nghị định 367, trò chơi lật thẻ bài cho tôi");
  expect(result.body.data.status).toBe("COMPLETED");
  expect(result.body.data.citations.map((item: { document_id: string }) => item.document_id)).toEqual(f.repository.documents.map((doc) => doc.id));
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
});

test("resumes a pending summary from the user's bare document codes", async () => {
  const f = await fixture();
  expect((await f.ask(ambiguousRequest)).body.data.status).toBe("NO_CONTEXT");
  expect(f.chats.records.at(-1)?.conversation_context).toMatchObject({ pending_action: { kind: "document_summary", source_count: 3 } });
  const result = await f.ask(codes);
  expect(result.body.data.status).toBe("COMPLETED");
  expect(result.body.data.citations).toHaveLength(3);
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.llm.complete.mock.calls[0]![0].systemPrompt).toContain("Tóm tắt riêng từng tài liệu");
  expect(f.chats.records.at(-1)?.question).toBe(codes);
  expect(f.chats.records.at(-1)?.conversation_context?.pending_action).toBeUndefined();
});

test("retains the pending task after an unknown code or an incomplete source list", async () => {
  const f = await fixture();
  await f.ask(ambiguousRequest);
  for (const reply of ["NLDSD, ND367, UNKNOWN", "NLDSD, ND367"]) {
    expect((await f.ask(reply)).body.data.status).toBe("NO_CONTEXT");
    expect(f.chats.records.at(-1)?.conversation_context?.pending_action).toMatchObject({ source_count: 3 });
    expect(f.llm.complete).not.toHaveBeenCalled();
  }
  expect((await f.ask(codes)).body.data.status).toBe("COMPLETED");
});

test("never expands document codes as general knowledge without an operation or matching session", async () => {
  const f = await fixture();
  await f.ask(ambiguousRequest);
  for (const reply of [codes, "UNKNOWN1, UNKNOWN2"]) {
    const result = await f.ask(reply, f.userBToken, "new-session");
    expect(result.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  }
  expect(f.llm.complete).not.toHaveBeenCalled();
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
});

test("does not reuse another owner's pending task or expose a code outside permission", async () => {
  const f = await fixture();
  await f.ask(ambiguousRequest);
  expect((await f.ask(codes, f.userAToken)).body.data.status).toBe("NO_CONTEXT");
  await f.ask(ambiguousRequest, f.userAToken);
  const denied = await f.ask(codes, f.userAToken);
  expect(denied.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(JSON.stringify(denied.body)).not.toContain("Nghị định 367");
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("a self-contained new topic ends the pending task instead of resuming it later", async () => {
  const f = await fixture();
  await f.ask(ambiguousRequest);
  f.llm.complete.mockResolvedValueOnce(JSON.stringify({ status: "ANSWERED", answer: "Do tán xạ ánh sáng." }));
  expect((await f.ask("Vì sao bầu trời có màu xanh?")).body.data.status).toBe("CONVERSATION");
  f.llm.complete.mockClear();
  expect((await f.ask(codes)).body.data.status).toBe("NO_CONTEXT");
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("requires authentication and rejects client-injected clarification state without consuming the task", async () => {
  const f = await fixture();
  await f.ask(ambiguousRequest);
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: codes, session_id: "source-clarification" })).status).toBe(401);
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.userBToken}`).send({ question: codes, session_id: "source-clarification", conversation_context: { pending_action: { kind: "document_summary" } } })).status).toBe(400);
  expect((await f.ask(codes)).body.data.status).toBe("COMPLETED");
});

test("rechecks READY and permissions when supplied codes finish the pending selection", async () => {
  const f = await fixture();
  await f.ask(ambiguousRequest);
  f.repository.documents[1]!.status = "FAILED";
  expect((await f.ask(codes)).body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(f.llm.complete).not.toHaveBeenCalled();
  f.repository.documents[1]!.status = "READY";
  expect((await f.ask(codes)).body.data.status).toBe("COMPLETED");
});
