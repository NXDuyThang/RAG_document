import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import { DocumentAccessService } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { ChatRecordInput, ChatRepository } from "../../src/domain/rag/types";
import type { AuthorizedDocumentFilters, SearchCandidate, SearchDocument, SearchRepository } from "../../src/domain/search/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const secret = "integration-rag-secret-at-least-32-characters";
const departmentA = "64b000000000000000000001";
const departmentB = "64b000000000000000000002";
const category = "64d000000000000000000001";
type FixtureDocument = SearchDocument & { department_id: string; category_id: string; access_level: "PUBLIC" | "DEPARTMENT"; allowed_department_ids: string[]; allowed_user_ids: string[]; status: "READY" };

class Chats implements ChatRepository {
  records: ChatRecordInput[] = [];
  async ensureIndexes() {}
  async create(input: ChatRecordInput) { this.records.push(input); return { id: `64f00000000000000000000${this.records.length}` }; }
}

class RagRepository implements SearchRepository {
  candidateCalls: string[][] = [];
  constructor(readonly documents: FixtureDocument[], readonly chunks: SearchCandidate[]) {}
  async ensureIndexes() {}
  async findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> {
    const access = new DocumentAccessService();
    return this.documents.filter((document) => access.canReadDocument(user, document) && (!filters.department_id || document.department_id === filters.department_id) && (!filters.category_id || document.category_id === filters.category_id) && (!filters.document_ids || filters.document_ids.includes(document.id)));
  }
  async keywordCandidates(_query: string, ids: string[]) { this.candidateCalls.push(ids); return this.chunks.filter((chunk) => ids.includes(chunk.document_id)); }
  async vectorCandidates(_vector: readonly number[], ids: string[]) { this.candidateCalls.push(ids); return this.chunks.filter((chunk) => ids.includes(chunk.document_id)); }
  async countIdentifierOccurrences() { return 0; }
}

async function fixture(ragLimit = 100) {
  const now = new Date();
  const users: UserRecord[] = [
    { id: "64a000000000000000000001", username: "usera", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User A", role: "USER", department_id: departmentA, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000002", username: "userb", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User B", role: "USER", department_id: departmentB, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const documents: FixtureDocument[] = [
    { id: "64c000000000000000000001", document_code: "PUB.01", title: "Quy trình chung", version: "1", department_id: departmentA, category_id: category, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
    { id: "64c000000000000000000002", document_code: "PB.02", title: "Bí mật phòng B", version: "1", department_id: departmentB, category_id: category, access_level: "DEPARTMENT", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
  ];
  const chunks: SearchCandidate[] = [
    { key: "64e000000000000000000001", match_type: "CHUNK", chunk_index: 0, document_id: documents[0]!.id, content: "Nhân viên nộp hồ sơ trong năm ngày làm việc.", page_number: 1, raw_score: 0.9 },
    { key: "64e000000000000000000002", match_type: "CHUNK", chunk_index: 0, document_id: documents[1]!.id, content: "Nội dung tuyệt mật của phòng B.", page_number: 4, raw_score: 0.95 },
  ];
  const repository = new RagRepository(documents, chunks);
  const chats = new Chats();
  const embeddings = { embedBatch: jest.fn(async () => [Array(10).fill(0.01) as number[]]) };
  const llm = { complete: jest.fn(async () => JSON.stringify({ status: "COMPLETED", answer: "Thời hạn là năm ngày làm việc.", citation_keys: ["C1"] })) };
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentA, departmentB]), audits: new InMemoryAudits(), masterData: new InMemoryMasterData(), searchRepository: repository, embeddingProvider: embeddings, chatRepository: chats, ragLlmProvider: llm, ragLimit, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "usera" | "userb") => (await request(app).post("/api/v1/auth/login").send({ username, password: "UserPass123!" })).body.data.access_token as string;
  return { app, repository, chats, embeddings, llm, userAToken: await login("usera"), userBToken: await login("userb") };
}

test("RAG requires authentication", async () => {
  const { app } = await fixture();
  expect((await request(app).post("/api/v1/rag/query").send({ question: "Thời hạn?" })).status).toBe(401);
});

test("returns a cited answer and stores the chat for an authorized user", async () => {
  const { app, repository, chats, userAToken } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời hạn nộp hồ sơ?", session_id: "demo-session", filters: { document_ids: ["64c000000000000000000001"] } });
  expect(response.status).toBe(200);
  expect(response.body.data).toMatchObject({ chat_id: expect.any(String), session_id: "demo-session", status: "COMPLETED", answer: "Thời hạn là năm ngày làm việc.", citations: [{ document_id: "64c000000000000000000001", chunk_id: "64e000000000000000000001" }] });
  expect(repository.candidateCalls[0]).toEqual(["64c000000000000000000001"]);
  expect(chats.records[0]).toMatchObject({ status: "COMPLETED", user_id: "64a000000000000000000001" });
});

test("counts and lists only authorized READY documents without invoking the model", async () => {
  const { app, llm, repository, userAToken, userBToken, chats } = await fixture();
  const count = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Tôi có thể xem bao nhiêu tài liệu?" });
  expect(count.status).toBe(200);
  expect(count.body.data).toMatchObject({ status: "CATALOG", total_documents: 1, citations: [], documents: [] });
  expect(count.body.data.answer).toBe("Bạn có thể xem 1 tài liệu.");
  const list = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Liệt kê danh sách tài liệu" });
  expect(list.body.data.documents).toEqual([{ document_id: repository.documents[0]!.id, document_title: "Quy trình chung", document_code: "PUB.01", version: "1" }]);
  expect(list.body.data.answer).toBe("Tìm thấy 1 tài liệu bạn được phép xem.");
  expect(JSON.stringify(list.body)).not.toContain("Bí mật phòng B");
  const filtered = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question: "Danh sách tài liệu về bí mật" });
  expect(filtered.body.data).toMatchObject({ status: "CATALOG", total_documents: 1 });
  const absent = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Danh sách tài liệu về bí mật" });
  expect(absent.body.data).toMatchObject({ status: "CATALOG", total_documents: 0, documents: [] });
  const forbiddenFilter = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Liệt kê danh sách tài liệu", filters: { document_ids: [repository.documents[1]!.id] } });
  expect(forbiddenFilter.body.data).toMatchObject({ status: "CATALOG", total_documents: 0, documents: [] });
  expect(llm.complete).not.toHaveBeenCalled();
  expect(chats.records.at(-1)?.answer).not.toContain("Bí mật phòng B");
});

test("refuses a question outside the document scope before retrieval or model calls", async () => {
  const { app, repository, llm, embeddings, userAToken } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời tiết hôm nay thế nào?" });
  expect(response.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(repository.candidateCalls).toHaveLength(0);
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
  expect(llm.complete).not.toHaveBeenCalled();
});

test("an unauthorized document filter is indistinguishable from a missing document and never reaches retrieval or LLM", async () => {
  const { app, repository, llm, userAToken } = await fixture();
  for (const documentId of ["64c000000000000000000002", "64c000000000000000000099"]) {
    const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Cho tôi nội dung", filters: { document_ids: [documentId] } });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
    expect(JSON.stringify(response.body)).not.toContain("Bí mật phòng B");
  }
  expect(repository.candidateCalls).toHaveLength(0);
  expect(llm.complete).not.toHaveBeenCalled();
});

test.each([
  {},
  { question: "" },
  { question: "x", extra: true },
  { question: "x", session_id: "s".repeat(101) },
  { question: "x", filters: { document_ids: ["bad"] } },
  { question: "x", filters: { document_ids: Array(51).fill("64c000000000000000000001") } },
])("rejects invalid RAG input %#", async (body) => {
  const { app, userAToken } = await fixture();
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send(body)).status).toBe(400);
});

test("returns 503 and stores FAILED without exposing provider errors", async () => {
  const { app, llm, chats, userAToken } = await fixture();
  llm.complete.mockRejectedValue(new Error("provider secret response"));
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời hạn?" });
  expect(response.status).toBe(503);
  expect(response.body.error.code).toBe("DEPENDENCY_UNAVAILABLE");
  expect(JSON.stringify(response.body)).not.toContain("provider secret response");
  expect(chats.records.at(-1)).toMatchObject({ status: "FAILED", error_code: "LLM_UNAVAILABLE" });
});

test("repeated RAG requests are rate limited", async () => {
  const { app, userAToken } = await fixture(1);
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời hạn?" })).status).toBe(200);
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời hạn?" })).status).toBe(429);
});
