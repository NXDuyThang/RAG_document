import express from "express";
import request from "supertest";
import { sign } from "jsonwebtoken";
import { AuthService } from "../../src/domain/auth/AuthService";
import { RagService } from "../../src/domain/rag/RagService";
import { createRagRouter } from "../../src/interfaces/http/ragRoutes";
import { errorHandler } from "../../src/common/middleware/errorHandler";
import { InMemoryAudits, InMemoryDepartments } from "../helpers/inMemoryAuth";
import { agentDocA, agentDocB, agentSecretDoc, documentAgentFixture, stopMessage, toolMessage } from "../helpers/documentAgentFixture";
import type { LlmToolMessage } from "../../src/infrastructure/ollama/LlmProvider";

function fixture(sequence?: LlmToolMessage[], limit = 100) {
  const f = documentAgentFixture(sequence);
  const agentComplete = f.llm.complete.getMockImplementation()!;
  f.llm.complete.mockImplementation(async (request) => Object.hasOwn(JSON.parse(request.userPrompt), "CONTEXT")
    ? JSON.stringify({ status: "COMPLETED", answer: "Nghỉ phép theo nguồn được phép đọc.", citation_keys: ["C1"] })
    : agentComplete(request));
  const secret = "document-agent-test-secret-at-least-32-chars";
  const auth = new AuthService(f.users, new InMemoryDepartments([f.actor.department_id!]), new InMemoryAudits(), { jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const service = new RagService(f.search, f.embeddings, f.llm, f.chats, { keywordCandidates: 10, vectorCandidates: 10, rrfK: 60, topK: 6, maxContextTokens: 6000, minVectorScore: 0.5, dimensions: 10, embeddingModel: "local-embed", llmProvider: "ollama", llmModel: "local-chat", llmTimeoutMs: 1000, maxConcurrentRequests: 2, maxAnswerChars: 4000, circuitFailureThreshold: 3, circuitOpenMs: 30000 }, undefined, { users: f.users, masterData: f.masterData }, f.agent);
  const app = express(); app.use(express.json()); app.use("/api/v1", createRagRouter(auth, service, limit)); app.use(errorHandler);
  const token = sign({ sub: f.actor.id, role: f.actor.role, type: "access", token_version: 0 }, secret, { expiresIn: "15m" });
  return { ...f, app, token, service };
}

test("serves a multi-step read-only Agent through the authenticated RAG endpoint and persists all provenance", async () => {
  const f = fixture([toolMessage(["search_documents", { query: "nghỉ phép" }]), toolMessage(["read_document", { document_id: agentDocA }], ["read_document", { document_id: agentDocB }]), toolMessage(["get_document_relations", { document_id: agentDocA }]), stopMessage]);
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung nghỉ phép và quan hệ thay thế" });
  expect(response.status).toBe(200);
  expect(response.body.data.status).toBe("COMPLETED");
  expect(response.body.data.citations).toEqual(expect.arrayContaining([expect.objectContaining({ source_kind: "RELATION", chunk_id: null })]));
  expect(f.chats.records[0]?.answer_document_ids?.sort()).toEqual([agentDocA, agentDocB]);
  expect(f.chats.records[0]?.retrieved_chunk_ids).toHaveLength(2);
  expect(response.body.data).not.toHaveProperty("answer_document_ids");
  expect(response.body.data).not.toHaveProperty("tools");
  expect(f.relations.create).not.toHaveBeenCalled(); expect(f.relations.delete).not.toHaveBeenCalled();
});

test("validates auth, question, extra tool parameters and expired/missing context before planning", async () => {
  const f = fixture();
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "So sánh nội dung" })).status).toBe(401);
  for (const body of [{ question: "" }, { question: "Đọc", tools: ["delete_document"] }, { question: "Đọc", filters: { document_ids: ["invalid"] } }]) {
    expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send(body)).status).toBe(400);
  }
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Đọc", session_id: "session", context_chat_id: "64f000000000000000000099" })).status).toBe(404);
  expect(f.llm.callTools).not.toHaveBeenCalled();
});

test("does not reveal documents outside ACL or an explicit document scope", async () => {
  const f = fixture();
  const denied = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung", filters: { document_ids: [agentSecretDoc] } });
  expect(denied.status).toBe(200); expect(denied.body.data.status).toBe("NO_CONTEXT");
  expect(f.llm.callTools).not.toHaveBeenCalled();
  const scoped = fixture([toolMessage(["read_document", { document_id: agentDocB }]), stopMessage]);
  const response = await request(scoped.app).post("/api/v1/rag/query").set("authorization", `Bearer ${scoped.token}`).send({ question: "So sánh nội dung", filters: { document_ids: [agentDocA] } });
  expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(scoped.search.reads).toEqual([]);
});

test("stops with 403 when the actor loses permission during tool planning", async () => {
  const f = fixture();
  f.llm.callTools.mockImplementation(async () => { f.actor.status = "LOCKED"; return toolMessage(["read_document", { document_id: agentDocA }]); });
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung" });
  expect(response.status).toBe(403); expect(f.search.reads).toEqual([]);
});

test("redacts answers when a source is revoked during generation", async () => {
  const f = fixture();
  f.llm.complete.mockImplementation(async () => { f.search.documents[0]!.deleted_at = new Date(); return JSON.stringify({ status: "COMPLETED", answer: "NỘI DUNG KHÔNG ĐƯỢC TRẢ", citation_keys: ["C1"] }); });
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung" });
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(JSON.stringify(response.body)).not.toContain("NỘI DUNG KHÔNG ĐƯỢC TRẢ");
  expect(f.chats.records[0]?.status).toBe("NO_CONTEXT");
});

test("uses generic clarification text and refuses unexpected model/provider output safely", async () => {
  const f = fixture();
  f.llm.complete.mockResolvedValue(JSON.stringify({ status: "NEEDS_CLARIFICATION", answer: "PRIVATE MODEL TEXT" }));
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung" });
  expect(response.body.data.answer).toContain("nêu rõ tên hoặc mã");
  expect(JSON.stringify(response.body)).not.toContain("PRIVATE MODEL TEXT");
  const failed = fixture(); failed.llm.callTools.mockRejectedValue(new Error("PRIVATE PROVIDER ERROR"));
  const failure = await request(failed.app).post("/api/v1/rag/query").set("authorization", `Bearer ${failed.token}`).send({ question: "So sánh nội dung" });
  expect(failure.status).toBe(503); expect(JSON.stringify(failure.body)).not.toContain("PRIVATE PROVIDER ERROR");
  expect(failed.chats.records[0]?.error_code).toBe("AGENT_UNAVAILABLE");
});

test("rate-limits repeated requests without allowing an unbounded Agent loop", async () => {
  const f = fixture(undefined, 1);
  const ask = () => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung" });
  expect((await ask()).status).toBe(200); expect((await ask()).status).toBe(429);
  expect(f.chats.records).toHaveLength(1);
});

test("returns a safe 503 and records a budget failure instead of a partial answer", async () => {
  const f = fixture(); f.config.maxSteps = 1;
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung" });
  expect(response.status).toBe(503); expect(response.body.error.code).toBe("DEPENDENCY_UNAVAILABLE");
  expect(f.chats.records[0]).toMatchObject({ status: "FAILED", error_code: "AGENT_LIMIT_REACHED" });
  expect(f.llm.complete).not.toHaveBeenCalled();
});

test("does not open a shared provider circuit merely because individual questions exceed their Agent budget", async () => {
  const f = fixture(); f.config.maxSteps = 1;
  f.llm.callTools.mockImplementation(async () => toolMessage(["read_document", { document_id: agentDocA }]));
  for (let i = 0; i < 4; i += 1) {
    expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "So sánh nội dung" })).status).toBe(503);
  }
  expect(f.llm.callTools).toHaveBeenCalledTimes(4);
  expect(f.chats.records.every((r) => r.error_code === "AGENT_LIMIT_REACHED")).toBe(true);
});

test.each(["Xin chào!", "Cảm ơn bạn", "Tạm biệt", "Bạn có thể làm gì?", "hello"])("answers social messages without invoking Agent or document tools: %s", async (question) => {
  const f = fixture(); f.search.documents = [];
  const search = jest.spyOn(f.search, "findAuthorizedDocuments");
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question, session_id: "social-session" });
  expect(response.status).toBe(200); expect(response.body.data).toMatchObject({ status: "CONVERSATION", citations: [], session_id: "social-session" });
  expect(response.body.data.answer).not.toContain("Không tìm thấy đủ thông tin");
  expect(f.llm.callTools).not.toHaveBeenCalled(); expect(f.llm.complete).not.toHaveBeenCalled(); expect(f.embeddings.embedBatch).not.toHaveBeenCalled(); expect(search).not.toHaveBeenCalled();
});

test("does not skip document tools when a greeting accompanies a content request", async () => {
  const f = fixture();
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Xin chào! Tóm tắt nội dung tài liệu." });
  expect(response.body.data.status).toBe("COMPLETED"); expect(f.llm.callTools).not.toHaveBeenCalled(); expect(f.llm.complete).toHaveBeenCalledTimes(1); expect(response.body.data.citations).not.toHaveLength(0);
});

test("keeps authentication, request validation and session ownership validation for social replies", async () => {
  const f = fixture();
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "hello" })).status).toBe(401);
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "hello", tools: [] })).status).toBe(400);
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "hello", session_id: "missing", context_chat_id: "64f000000000000000000099" })).status).toBe(404);
  expect(f.chats.records).toHaveLength(0);
  f.actor.status = "LOCKED";
  expect((await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "hello" })).status).toBe(401);
});

test("applies the same rate limit to repeated source-free greetings", async () => {
  const f = fixture(undefined, 1);
  const ask = () => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "hello" });
  expect((await ask()).status).toBe(200); expect((await ask()).status).toBe(429);
  expect(f.chats.records).toHaveLength(1); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test.each([
  "Thời hạn nộp hồ sơ là bao lâu?", "Tom tat noi dung", "Quy trình thay thế thiết bị là gì?",
  "Tổng hợp nội dung", "Thông tin liên quan đến nghỉ phép là gì?",
])("uses one generation and no planner for a simple content request: %s", async (question) => {
  const f = fixture(); f.search.leakCandidates = true;
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question, filters: { document_ids: [agentDocA] } });
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("COMPLETED");
  expect(f.llm.callTools).not.toHaveBeenCalled(); expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.embeddings.embedBatch).toHaveBeenCalledTimes(["Tom tat noi dung", "Tổng hợp nội dung"].includes(question) ? 0 : 1);
  expect(response.body.data.citations.every((c: { document_id: string }) => c.document_id === agentDocA)).toBe(true);
  const prompt = f.llm.complete.mock.calls[0]![0].userPrompt;
  expect(prompt).not.toContain("NỘI DUNG BÍ MẬT"); expect(prompt).not.toContain(agentDocB);
  expect(f.chats.records[0]?.answer_document_ids).toEqual([agentDocA]);
});

test.each(["So sánh nội dung", "Đối chiếu nội dung", "Tổng hợp các tài liệu", "Quan hệ thay thế giữa các tài liệu", "Compare documents", "Tài liệu nào thay thế quy trình cũ?"])("keeps multi-step requests on the Agent route: %s", async (question) => {
  const f = fixture();
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question });
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("COMPLETED");
  expect(f.llm.callTools).toHaveBeenCalled();
});

test.each([agentSecretDoc, "64c000000000000000000099"])("does not send unauthorized or missing simple-query sources to a model: %s", async (id) => {
  const f = fixture();
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Thời hạn nghỉ phép?", filters: { document_ids: [id] } });
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(f.llm.complete).not.toHaveBeenCalled(); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test.each(["locked", "token"])("rejects a simple answer if the account changes during generation: %s", async (change) => {
  const f = fixture();
  f.llm.complete.mockImplementation(async () => {
    if (change === "locked") f.actor.status = "LOCKED";
    else f.actor.token_version += 1;
    return JSON.stringify({ status: "COMPLETED", answer: "PRIVATE ANSWER", citation_keys: ["C1"] });
  });
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Thời hạn nghỉ phép?" });
  expect(response.status).toBe(403); expect(JSON.stringify(response.body)).not.toContain("PRIVATE ANSWER");
  expect(f.chats.records).toHaveLength(0); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test("redacts a simple answer when even an uncited context source loses access", async () => {
  const f = fixture();
  f.llm.complete.mockImplementation(async () => {
    f.search.documents[1]!.deleted_at = new Date();
    return JSON.stringify({ status: "COMPLETED", answer: "PRIVATE ANSWER", citation_keys: ["C1"] });
  });
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Thời hạn nghỉ phép?" });
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(JSON.stringify(response.body)).not.toContain("PRIVATE ANSWER"); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test("does not retry simple generation with sources revoked after malformed output", async () => {
  const f = fixture();
  f.llm.complete.mockImplementation(async () => { f.search.documents[0]!.deleted_at = new Date(); return "invalid JSON"; });
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Thời hạn nghỉ phép?" });
  expect(response.status).toBe(200); expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(f.llm.complete).toHaveBeenCalledTimes(1); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test("stops simple retrieval before generation when the actor is locked during embedding", async () => {
  const f = fixture();
  f.embeddings.embedBatch.mockImplementation(async () => { f.actor.status = "LOCKED"; return [Array(10).fill(0.01) as number[]]; });
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "Thời hạn nghỉ phép?" });
  expect(response.status).toBe(403); expect(f.llm.complete).not.toHaveBeenCalled(); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test("keeps metadata deterministic and applies rate limiting to repeated simple RAG", async () => {
  const f = fixture(undefined, 2);
  const ask = (question: string) => request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question });
  expect((await ask("Tài liệu NP.01 do ai đăng lên?")).body.data.status).toBe("CATALOG");
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled(); expect(f.llm.complete).not.toHaveBeenCalled();
  expect((await ask("Thời hạn nghỉ phép?")).status).toBe(200);
  expect((await ask("Thời hạn nghỉ phép?")).status).toBe(429);
  expect(f.llm.complete).toHaveBeenCalledTimes(1); expect(f.llm.callTools).not.toHaveBeenCalled();
});

test("streams real stages before generation completes and emits only the validated final answer", async () => {
  const f = fixture();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  f.llm.complete.mockImplementation(async () => { await gate; return JSON.stringify({ status: "COMPLETED", answer: "VERIFIED ANSWER", citation_keys: ["C1"] }); });
  let sawProgressBeforeAnswer = false;
  const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).set("accept", "text/event-stream")
    .send({ question: "Thời hạn nghỉ phép?" }).buffer(true).parse((res, callback) => {
      let text = "";
      res.on("data", (chunk: Buffer) => {
        text += chunk.toString();
        if (text.includes('"stage":"generating"') && !text.includes("event: result")) {
          sawProgressBeforeAnswer = true; expect(text).not.toContain("VERIFIED ANSWER"); release();
        }
      });
      res.on("end", () => callback(null, text));
      res.on("error", callback);
    }).timeout(5000);
  expect(sawProgressBeforeAnswer).toBe(true); expect(response.status).toBe(200);
  expect(response.headers["cache-control"]).toContain("no-store"); expect(response.headers["x-accel-buffering"]).toBe("no");
  const text = String(response.body);
  expect(text).toContain('"stage":"finding"'); expect(text).toContain('"stage":"building_context"'); expect(text).toContain('"stage":"checking"');
  expect(text).toContain("event: result"); expect(text).toContain("VERIFIED ANSWER"); expect(f.chats.records).toHaveLength(1);
});

test("does not emit partial streamed answers after account or source revocation", async () => {
  for (const change of ["source", "account"]) {
    const f = fixture();
    f.llm.complete.mockImplementation(async () => {
      if (change === "source") f.search.documents[0]!.deleted_at = new Date();
      else f.actor.status = "LOCKED";
      return JSON.stringify({ status: "COMPLETED", answer: "PRIVATE ANSWER", citation_keys: ["C1"] });
    });
    const response = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).set("accept", "text/event-stream").send({ question: "Thời hạn nghỉ phép?" });
    expect(response.text).not.toContain("PRIVATE ANSWER");
    if (change === "source") expect(response.text).toContain('"status":"NO_CONTEXT"');
    else { expect(response.text).toContain("event: failure"); expect(response.text).toContain('"status":403'); }
  }
});

test("validates stream auth/body/context and keeps rate-limit retry headers", async () => {
  const f = fixture(undefined, 1);
  expect((await request(f.app).post("/api/v1/rag/query").set("accept", "text/event-stream").send({ question: "Thời hạn?" })).status).toBe(401);
  const invalid = fixture();
  expect((await request(invalid.app).post("/api/v1/rag/query").set("authorization", `Bearer ${invalid.token}`).set("accept", "text/event-stream").send({ question: "", tools: [] })).status).toBe(400);
  const missing = await request(invalid.app).post("/api/v1/rag/query").set("authorization", `Bearer ${invalid.token}`).set("accept", "text/event-stream").send({ question: "Thời hạn?", session_id: "missing", context_chat_id: "64f000000000000000000099" });
  expect(missing.text).toContain('"status":404'); expect(missing.text).not.toContain("event: result");
  await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).send({ question: "hello" });
  const busy = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).set("accept", "text/event-stream").send({ question: "Thời hạn?" });
  expect(busy.status).toBe(429); expect(Number(busy.headers["retry-after"])).toBeGreaterThan(0);
});

test("returns a bounded retry hint before opening a stream when concurrency is exhausted", async () => {
  const f = fixture(); let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let notify!: () => void; const started = new Promise<void>((resolve) => { notify = resolve; });
  let calls = 0;
  f.llm.complete.mockImplementation(async () => { calls += 1; if (calls === 2) notify(); await gate; return JSON.stringify({ status: "COMPLETED", answer: "Answer", citation_keys: ["C1"] }); });
  const inFlight = [1, 2].map(() => f.service.query({ question: "Thời hạn nghỉ phép?" }, f.actor));
  try {
    await started;
    const busy = await request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f.token}`).set("accept", "text/event-stream").send({ question: "Thời hạn?" });
    expect(busy.status).toBe(429); expect(busy.headers["retry-after"]).toBe("5"); expect(busy.headers["content-type"]).toContain("application/json");
  } finally { release(); await Promise.all(inFlight); }
});
