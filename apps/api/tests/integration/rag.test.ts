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
type FixtureDocument = SearchDocument & { department_id: string; category_id: string; access_level: "PUBLIC" | "DEPARTMENT" | "RESTRICTED"; allowed_department_ids: string[]; allowed_user_ids: string[]; status: "READY" | "PENDING" | "PROCESSING" | "FAILED"; deleted_at?: Date };

class Chats implements ChatRepository {
  records: ChatRecordInput[] = [];
  async ensureIndexes() {}
  async create(input: ChatRecordInput) { this.records.push(input); return { id: `64f00000000000000000000${this.records.length}` }; }
  async findLatestBySession(userId: string, sessionId: string) { return [...this.records].reverse().find((record) => record.user_id === userId && record.session_id === sessionId && record.status !== "CONVERSATION") ?? null; }
  async findById(id: string) { return this.records.find((_record, index) => id === `64f00000000000000000000${index + 1}`) ?? null; }
  async findRecentBySession(userId: string, sessionId: string, limit: number) { return [...this.records].reverse().filter((record) => record.user_id === userId && record.session_id === sessionId && ["COMPLETED", "CATALOG", "CONVERSATION"].includes(record.status)).slice(0, limit); }
}

class RagRepository implements SearchRepository {
  candidateCalls: string[][] = [];
  constructor(readonly documents: FixtureDocument[], readonly chunks: SearchCandidate[]) {}
  async ensureIndexes() {}
  async findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> {
    const access = new DocumentAccessService();
    return this.documents.filter((document) => document.status === "READY" && access.canReadDocument(user, document) && (!filters.department_id || document.department_id === filters.department_id) && (!filters.category_id || document.category_id === filters.category_id) && (!filters.document_ids || filters.document_ids.includes(document.id)));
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
    { id: "64a000000000000000000003", username: "admin", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const documents: FixtureDocument[] = [
    { id: "64c000000000000000000001", document_code: "PUB.01", title: "Quy trình chung", version: "1", department_id: departmentA, category_id: category, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
    { id: "64c000000000000000000002", document_code: "PB.02", title: "Bí mật phòng B", version: "1", department_id: departmentB, category_id: category, access_level: "DEPARTMENT", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
  ];
  const chunks: SearchCandidate[] = [
    { key: "64e000000000000000000001", match_type: "CHUNK", chunk_index: 0, document_id: documents[0]!.id, content: "Nhân viên nộp hồ sơ trong năm ngày làm việc.", page_number: 1, raw_score: 0.9 },
    { key: "64e000000000000000000002", match_type: "CHUNK", chunk_index: 0, document_id: documents[1]!.id, content: "Nội dung tuyệt mật của phòng B.", page_number: 4, raw_score: 0.95 },
  ];
  documents[0]!.created_by = users[0]!.id;
  documents[0]!.file_type = "PDF";
  documents[1]!.created_by = users[1]!.id;
  const masterData = new InMemoryMasterData([
    { id: departmentA, name: "Hành chính", code: "HC", status: "ACTIVE", created_at: now, updated_at: now },
    { id: departmentB, name: "Phòng bí mật", code: "BM", status: "ACTIVE", created_at: now, updated_at: now },
  ], [
    { id: category, name: "Quy trình", code: "QT", status: "ACTIVE", created_at: now, updated_at: now },
    { id: "64d000000000000000000002", name: "Thông báo", code: "TB", status: "ACTIVE", created_at: now, updated_at: now },
    { id: "64d000000000000000000003", name: "Loại cũ", code: "OLD", status: "INACTIVE", created_at: now, updated_at: now },
  ]);
  const repository = new RagRepository(documents, chunks);
  const chats = new Chats();
  const embeddings = { embedBatch: jest.fn(async () => [Array(10).fill(0.01) as number[]]) };
  const llm = { complete: jest.fn(async () => JSON.stringify({ status: "COMPLETED", answer: "Thời hạn là năm ngày làm việc.", citation_keys: ["C1"] })) };
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentA, departmentB]), audits: new InMemoryAudits(), masterData, searchRepository: repository, embeddingProvider: embeddings, chatRepository: chats, ragLlmProvider: llm, ragLimit, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "usera" | "userb" | "admin") => (await request(app).post("/api/v1/auth/login").send({ username, password: "UserPass123!" })).body.data.access_token as string;
  return { app, repository, chats, embeddings, llm, masterData, userAToken: await login("usera"), userBToken: await login("userb"), adminToken: await login("admin") };
}

test.each([
  ["Hệ thống có bao nhiêu phòng ban?", "Hệ thống có 2 phòng ban đang hoạt động."],
  ["Liệt kê các phòng ban trong hệ thống", "Hành chính (HC)"],
  ["Số lượng loại tài liệu là bao nhiêu?", "Hệ thống có 2 loại tài liệu đang hoạt động."],
  ["Tài liệu PUB.01 là loại tài liệu nào?", "Loại tài liệu: Quy trình"],
  ["Loại tài liệu của PUB.01 là gì?", "Loại tài liệu: Quy trình"],
  ["PUB.01 do ai đăng lên?", "Người đăng: User A"],
  ["Ai là người đăng tài liệu PUB.01?", "Người đăng: User A"],
  ["Tài liệu PUB.01 được ai tải lên?", "Người đăng: User A"],
  ["Tài liệu PUB.01 thuộc phòng nào?", "Phòng ban: Hành chính"],
  ["Tài liệu PUB.01 thuộc phòng ban nào và do ai đăng lên?", "Người đăng: User A"],
  ["Tài liệu PUB.01 có phiên bản nào?", "Phiên bản: 1"],
  ["Tài liệu PUB.01 có phiên bản bao nhiêu?", "Phiên bản: 1"],
  ["Tài liệu PUB.01 có định dạng gì?", "Định dạng: PDF"],
  ["Liệt kê các tài liệu PDF", "Định dạng: PDF"],
  ["Có bao nhiêu tài liệu PDF?", "Có 1 tài liệu"],
  ["Liệt kê tài liệu người tải lên là User A", "Người đăng: User A"],
  ["Danh sách tài liệu thuộc loại \"Quy trình\"", "Quy trình chung"],
  ["Phòng ban Hành chính có bao nhiêu tài liệu?", "Có 1 tài liệu"],
  ["Có bao nhiêu tài liệu do User A đăng lên?", "Có 1 tài liệu"],
  ["Có bao nhiêu loại tài liệu thuộc phòng ban Hành chính?", "Có 1 loại tài liệu"],
  ["Có bao nhiêu tài liệu thuộc loại Không tồn tại?", "Có 0 tài liệu"],
  ["Tài liệu PUB.010 do ai đăng lên?", "Không tìm thấy tài liệu phù hợp"],
])("answers the intended entity and metadata field: %s", async (question, expected) => {
  const { app, userAToken, llm, embeddings } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question });
  expect(response.status).toBe(200);
  expect({ question, status: response.body.data.status }).toEqual({ question, status: "CATALOG" });
  expect(response.body.data.answer).toContain(expected);
  expect(llm.complete).not.toHaveBeenCalled();
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test.each([
  "Có bao nhiêu bước trong tài liệu PUB.01?",
  "Liệt kê các điều kiện trong tài liệu PUB.01",
  "Tóm tắt nội dung tài liệu PUB.01",
  "Nội dung tài liệu thuộc phòng ban Hành chính là gì?",
  "Thời hạn nộp hồ sơ trong tài liệu PUB.01?",
  "Mức tiền phạt khi nộp hồ sơ thử nghiệm muộn là bao nhiêu?",
])("routes content and content filters through RAG: %s", async (question) => {
  const { app, userAToken, llm, repository } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question });
  expect(response.status).toBe(200);
  expect({ question, status: response.body.data.status }).toEqual({ question, status: "COMPLETED" });
  expect(llm.complete).toHaveBeenCalled();
  expect(repository.candidateCalls.every((ids) => ids.length === 1 && ids[0] === repository.documents[0]!.id)).toBe(true);
});

test("answers metadata first and content second for a mixed question", async () => {
  const { app, userAToken } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Tài liệu PUB.01 do ai đăng lên và tóm tắt nội dung?" });
  expect(response.status).toBe(200);
  expect(response.body.data.status).toBe("COMPLETED");
  expect(response.body.data.answer).toContain("Người đăng: User A");
  expect(response.body.data.answer).toContain("Thời hạn là năm ngày");
});

test("compares both requested documents, and refuses comparisons with an unavailable source", async () => {
  const { app, userAToken, userBToken, llm, repository } = await fixture();
  const question = "So sánh thời hạn trong tài liệu PUB.01 và PB.02";
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question });
  expect(response.body.data.status).toBe("COMPLETED");
  expect(repository.candidateCalls[0]).toEqual(repository.documents.map((document) => document.id));
  llm.complete.mockClear();
  const forbidden = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question });
  expect(forbidden.body.data.status).toBe("NO_CONTEXT");
  expect(JSON.stringify(forbidden.body)).not.toContain("Bí mật phòng B");
  expect(llm.complete).not.toHaveBeenCalled();
});

test("compares metadata without asking the model to invent metadata", async () => {
  const { app, userBToken, llm } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question: "So sánh phòng ban của tài liệu PUB.01 và PB.02" });
  expect(response.body.data.status).toBe("CATALOG");
  expect(response.body.data.answer).toContain("Hành chính");
  expect(response.body.data.answer).toContain("Phòng bí mật");
  expect(llm.complete).not.toHaveBeenCalled();
});

test("keeps known metadata and explicitly refuses the unsupported content of a mixed question", async () => {
  const { app, userAToken, llm } = await fixture();
  llm.complete.mockResolvedValue(JSON.stringify({ status: "NO_CONTEXT", answer: "Không đủ dữ liệu", citation_keys: [] }));
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Tài liệu PUB.01 do ai đăng lên và mức tiền phạt khi nộp hồ sơ muộn?" });
  expect(response.body.data.status).toBe("CATALOG");
  expect(response.body.data.answer).toContain("Người đăng: User A");
  expect(response.body.data.answer).toContain("Không tìm thấy đủ thông tin");
  expect(response.body.data.citations).toEqual([]);
});

test("uses the selected historical turn rather than another later turn and rejects forged anchors", async () => {
  const { app, userAToken, userBToken, chats } = await fixture();
  const ask = (token: string, body: object) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send(body);
  const first = await ask(userBToken, { question: "Tài liệu PUB.01 do ai đăng lên?", session_id: "history-anchor" });
  await ask(userBToken, { question: "Tài liệu PB.02 do ai đăng lên?", session_id: "history-anchor" });
  const follow = { question: "Tài liệu đó thuộc phòng ban nào?", session_id: "history-anchor", context_chat_id: first.body.data.chat_id };
  expect((await ask(userBToken, follow)).body.data.answer).toContain("Phòng ban: Hành chính");
  expect((await ask(userAToken, follow)).status).toBe(404);
  expect((await ask(userBToken, { ...follow, session_id: "different" })).status).toBe(404);
  expect((await ask(userBToken, { ...follow, context_chat_id: "64f000000000000000000099" })).status).toBe(404);
  expect((await ask(userBToken, { ...follow, context_chat_id: "invalid" })).status).toBe(400);
  Object.assign(chats.records[0]!, { expires_at: new Date(0) });
  expect((await ask(userBToken, follow)).status).toBe(404);
});

test("resolves a follow-up only within the owner's session and rechecks current access", async () => {
  const { app, userAToken, userBToken, repository, chats } = await fixture();
  const ask = (token: string, question: string, session_id = "follow-up") => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question, session_id });
  expect((await ask(userBToken, "Tài liệu PB.02 do ai đăng lên?")).body.data.answer).toContain("User B");
  const otherOwner = await ask(userAToken, "Tài liệu đó thuộc phòng ban nào?");
  expect(otherOwner.body.data.answer).toContain("nêu tên hoặc mã tài liệu");
  expect(otherOwner.body.data.answer).not.toContain("Phòng bí mật");
  await ask(userAToken, "Tài liệu PUB.01 do ai đăng lên?", "own-session");
  const followup = await ask(userAToken, "Tài liệu đó thuộc phòng ban nào?", "own-session");
  expect(followup.body.data.answer).toContain("Phòng ban: Hành chính");
  expect((await ask(userAToken, "Tài liệu đó là loại tài liệu nào?", "own-session")).body.data.answer).toContain("Loại tài liệu: Quy trình");
  expect((await ask(userAToken, "Còn ai đăng lên?", "own-session")).body.data.answer).toContain("Người đăng: User A");
  repository.documents[0]!.access_level = "DEPARTMENT";
  repository.documents[0]!.department_id = departmentB;
  const revoked = await ask(userAToken, "Tài liệu đó do ai đăng lên?", "own-session");
  expect(revoked.body.data.answer).not.toContain("User A");
  expect(revoked.body.data.documents).toEqual([]);
  expect(chats.records.at(-1)?.answer).not.toContain("User A");
});

test("preserves the latest document reference after a source-free thank-you", async () => {
  const { app, userAToken } = await fixture();
  const ask = (question: string) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question, session_id: "social-follow-up" });
  expect((await ask("Tài liệu PUB.01 do ai đăng lên?")).body.data.status).toBe("CATALOG");
  expect((await ask("Cảm ơn bạn")).body.data.status).toBe("CONVERSATION");
  const follow = await ask("Tài liệu đó thuộc phòng ban nào?");
  expect(follow.body.data.answer).toContain("Phòng ban: Hành chính");
});

test("asks for clarification on an ambiguous reference instead of choosing a document", async () => {
  const { app, userBToken, llm } = await fixture();
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question: "Tài liệu thuộc phòng ban nào?" });
  expect(response.body.data.status).toBe("NO_CONTEXT");
  expect(response.body.data.answer).toContain("nêu tên hoặc mã tài liệu");
  expect(llm.complete).not.toHaveBeenCalled();
});

test("resolves my uploads and my department by account IDs, not display-name guesses", async () => {
  const { app, userBToken } = await fixture();
  for (const question of ["Có bao nhiêu tài liệu do tôi đăng?", "Phòng ban của tôi có bao nhiêu tài liệu?"]) {
    const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question });
    expect(response.body.data).toMatchObject({ status: "CATALOG", total_documents: 1 });
  }
});

test("does not merge two categories just because one name begins with the other", async () => {
  const { app, repository, masterData, userAToken } = await fixture();
  const id = "64d000000000000000000009";
  masterData.categories.push({ ...masterData.categories[0]!, id, name: "Quy trình kiểm soát", code: "QTK" });
  repository.documents.push({ ...repository.documents[0]!, id: "64c000000000000000000009", title: "Tài liệu kiểm soát", category_id: id });
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Có bao nhiêu tài liệu thuộc loại Quy trình?" });
  expect(response.body.data.total_documents).toBe(1);
});

test("does not mistake a document title containing Khóa for a management command", async () => {
  const { app, repository, userAToken } = await fixture();
  repository.documents[0]!.title = "Khóa học";
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: 'Tài liệu "Khóa học" thuộc loại nào?' });
  expect(response.body.data.status).toBe("CATALOG");
  expect(response.body.data.answer).toContain("Loại tài liệu: Quy trình");
});

test.each(["PENDING", "PROCESSING", "FAILED"] as const)("excludes %s documents from metadata and RAG even for Admin", async (status) => {
  const { app, adminToken, repository, llm } = await fixture();
  repository.documents[0]!.status = status;
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${adminToken}`).send({ question: "Tài liệu PUB.01 do ai đăng lên?" });
  expect(response.body.data.documents).toEqual([]);
  expect(response.body.data.answer).not.toContain("User A");
  expect(llm.complete).not.toHaveBeenCalled();
});

test("does not reveal restricted/deleted documents or inactive categories and rejects management commands", async () => {
  const { app, userAToken, adminToken, repository, llm } = await fixture();
  repository.documents[0]!.access_level = "RESTRICTED";
  const ask = (token: string, question: string) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question });
  expect((await ask(userAToken, "Tài liệu PUB.01 do ai đăng lên?")).body.data.documents).toEqual([]);
  repository.documents[0]!.deleted_at = new Date();
  expect((await ask(adminToken, "Tài liệu PUB.01 do ai đăng lên?")).body.data.documents).toEqual([]);
  expect((await ask(userAToken, "Có bao nhiêu loại tài liệu ngừng hoạt động?")).body.data.answer).toBe("Bạn chỉ được phép xem danh mục đang hoạt động.");
  expect((await ask(adminToken, "Có bao nhiêu loại tài liệu ngừng hoạt động?")).body.data.answer).toBe("Hệ thống có 1 loại tài liệu ngừng hoạt động.");
  expect((await ask(userAToken, "Hãy xóa tài liệu PUB.01")).body.data.answer).toContain("Hỏi đáp chỉ tra cứu thông tin");
  expect(llm.complete).not.toHaveBeenCalled();
});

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
  expect(list.body.data.answer).toBe("Tìm thấy 1 tài liệu.");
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

test("follows category counts through listing and an ordinal selection in the same session", async () => {
  const { app, userBToken, repository, chats, llm } = await fixture();
  const ask = (question: string) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question, session_id: "context-chain" });
  expect((await ask("Có bao nhiêu tài liệu thuộc loại Quy trình?")).body.data.total_documents).toBe(2);
  await ask("Cảm ơn");
  const list = await ask("Liệt kê chúng ra");
  expect(list.body.data.documents.map((document: { document_id: string }) => document.document_id)).toEqual(repository.documents.map((document) => document.id));
  expect(llm.complete).not.toHaveBeenCalled();
  const answer = await ask("Cái thứ hai nói về gì?");
  expect(answer.body.data).toMatchObject({ status: "COMPLETED", citations: [expect.objectContaining({ document_id: repository.documents[1]!.id })] });
  expect(chats.records.at(-1)?.question).toBe("Cái thứ hai nói về gì?");
  expect(chats.records.at(-1)?.conversation_context?.document_ids).toEqual([repository.documents[1]!.id]);
});

test("asks for clarification without changing list order when a source is revoked", async () => {
  const { app, userBToken, userAToken, repository, llm } = await fixture();
  const ask = (token: string, question: string, session = "list-access") => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question, session_id: session });
  await ask(userBToken, "Liệt kê danh sách tài liệu");
  repository.documents[1]!.status = "FAILED";
  expect((await ask(userBToken, "Cái thứ hai nói về gì?")).body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect((await ask(userAToken, "Liệt kê chúng ra")).body.data.status).toBe("NO_CONTEXT");
  expect((await ask(userBToken, "Cái thứ hai nói về gì?", "new-session")).body.data.status).toBe("NO_CONTEXT");
  expect(llm.complete).not.toHaveBeenCalled();
});

test("retains uploader criteria for listing after a metadata count", async () => {
  const { app, userBToken, llm } = await fixture();
  const ask = (question: string) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userBToken}`).send({ question, session_id: "uploader-context" });
  expect((await ask("Có bao nhiêu tài liệu do tôi đăng?")).body.data.total_documents).toBe(1);
  const result = await ask("Liệt kê chúng ra");
  expect(result.body.data).toMatchObject({ status: "CATALOG", documents: [expect.objectContaining({ document_code: "PB.02" })] });
  expect(llm.complete).not.toHaveBeenCalled();
});

test("answers system account counts from user records without document citations", async () => {
  const { app, adminToken, userAToken, repository, llm, embeddings, chats } = await fixture();
  const ask = (token: string, question: string) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question });
  for (const question of ["Có bao nhiêu tài khoản trong hệ thống?", "Hiện tại hệ thống có bao nhiêu tài khoản?", "Có bao nhiêu tài khoản trong hệ thống?"]) {
    const result = await ask(adminToken, question);
    expect(result.body.data).toMatchObject({ status: "CATALOG", answer: "Hệ thống có 3 tài khoản.", citations: [] });
    expect(result.body.data).not.toHaveProperty("total_documents");
  }
  expect((await ask(adminToken, "Có bao nhiêu tài khoản Admin?")).body.data.answer).toBe("Hệ thống có 1 tài khoản Admin.");
  expect((await ask(adminToken, "Có bao nhiêu tài khoản nhân viên trong hệ thống?")).body.data.answer).toBe("Hệ thống có 2 tài khoản người dùng thông thường.");
  expect((await ask(adminToken, "Số lượng người dùng thông thường?")).body.data.answer).toBe("Hệ thống có 2 tài khoản người dùng thông thường.");
  expect((await ask(adminToken, "Có bao nhiêu tài khoản bị khóa?")).body.data.answer).toBe("Hệ thống có 0 tài khoản bị khóa.");
  expect((await ask(userAToken, "Có bao nhiêu tài khoản trong hệ thống?")).status).toBe(403);
  expect((await request(app).post("/api/v1/rag/query").send({ question: "Có bao nhiêu tài khoản?" })).status).toBe(401);
  expect((await ask(adminToken, "Có bao nhiêu tài khoản thuộc nhóm không tồn tại?")).body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(repository.candidateCalls).toEqual([]);
  expect(llm.complete).not.toHaveBeenCalled();
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
  expect(chats.records.filter((record) => record.status === "CATALOG").every((record) => record.answer === "Đã trả thống kê tài khoản hệ thống cho Admin.")).toBe(true);
});

test("answers document metadata directly and filters category, department and uploader", async () => {
  const { app, repository, llm, embeddings, userAToken, chats } = await fixture();
  for (const [question, expected] of [
    ["Tài liệu PUB.01 thuộc loại nào?", "Loại tài liệu: Quy trình"],
    ["Tài liệu PUB.01 thuộc phòng ban nào?", "Phòng ban: Hành chính"],
    ["Tài liệu PUB.01 do ai đăng lên?", "Người đăng: User A"],
    ["Có những loại tài liệu nào?", "Quy trình (QT)"],
    ["Liệt kê tài liệu thuộc phòng ban Hành chính", "Quy trình chung"],
    ["Liệt kê các tài liệu thuộc loại Quy trình", "Quy trình chung"],
    ["Liệt kê tài liệu do User A đăng lên", "Người đăng: User A"],
    ["Có bao nhiêu tài liệu thuộc phòng ban Hành chính?", "Có 1 tài liệu"],
  ]) {
    const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("CATALOG");
    expect(response.body.data.answer).toContain(expected);
    expect(JSON.stringify(response.body)).not.toContain("Phòng bí mật");
    expect(JSON.stringify(response.body)).not.toContain("User B");
    expect(JSON.stringify(response.body)).not.toContain("password_hash");
  }
  expect(repository.candidateCalls).toHaveLength(0);
  expect(llm.complete).not.toHaveBeenCalled();
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
  expect(chats.records.every((record) => !record.answer?.includes("User A") && !record.answer?.includes("Hành chính"))).toBe(true);
});

test("metadata queries enforce authentication, validation and hide forbidden or missing resources", async () => {
  const { app, userAToken, llm } = await fixture();
  expect((await request(app).post("/api/v1/rag/query").send({ question: "Tài liệu thuộc phòng ban nào?" })).status).toBe(401);
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Tài liệu thuộc loại nào?", filters: { document_ids: ["invalid"] } })).status).toBe(400);
  for (const id of ["64c000000000000000000002", "64c000000000000000000099"]) {
    const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Tài liệu do ai đăng lên?", filters: { document_ids: [id] } });
    expect(response.body.data).toMatchObject({ status: "CATALOG", total_documents: 0, documents: [], answer: "Không tìm thấy tài liệu phù hợp trong phạm vi bạn được phép xem." });
  }
  // A read-only question can be repeated without changing document data.
  for (let repeat = 0; repeat < 2; repeat += 1) {
    const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Tài liệu PUB.01 do ai đăng lên?" });
    expect(response.body.data.answer).toContain("Người đăng: User A");
  }
  expect(llm.complete).not.toHaveBeenCalled();
});

test("counts category catalogue entries including unused categories instead of documents", async () => {
  const { app, repository, masterData, userAToken, adminToken, llm, embeddings } = await fixture();
  const findDocuments = jest.spyOn(repository, "findAuthorizedDocuments");
  for (const question of ["có bao nhiêu loại tài liệu", "ý của tôi là hệ thống này có bao nhiêu loại tài liệu", "he thong co may loai tai lieu?"]) {
    const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question, filters: {} });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: "CATALOG", answer: "Hệ thống có 2 loại tài liệu đang hoạt động.", documents: [], citations: [] });
    expect(response.body.data).not.toHaveProperty("total_documents");
  }
  const list = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Liệt kê các loại tài liệu trong hệ thống" });
  expect(list.body.data.answer).toContain("Thông báo (TB)");
  expect(list.body.data.answer).not.toContain("Loại cũ");
  const admin = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${adminToken}`).send({ question: "Hệ thống có bao nhiêu loại tài liệu?" });
  expect(admin.body.data.answer).toBe("Hệ thống có 3 loại tài liệu (2 đang hoạt động, 1 ngừng hoạt động).");
  // No uploaded document is needed for a system category to count.
  repository.documents.length = 0;
  const noDocuments = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Có bao nhiêu loại tài liệu?" });
  expect(noDocuments.body.data.answer).toBe("Hệ thống có 2 loại tài liệu đang hoạt động.");
  masterData.categories.length = 0;
  const empty = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Có bao nhiêu loại tài liệu?" });
  expect(empty.body.data.answer).toBe("Hệ thống có 0 loại tài liệu đang hoạt động.");
  expect(findDocuments).not.toHaveBeenCalled();
  expect(llm.complete).not.toHaveBeenCalled();
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test("category counts require authentication and valid requests while document counts stay separate", async () => {
  const { app, userAToken } = await fixture();
  expect((await request(app).post("/api/v1/rag/query").send({ question: "Có bao nhiêu loại tài liệu?" })).status).toBe(401);
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Có bao nhiêu loại tài liệu?", filters: { category_id: "bad" } })).status).toBe(400);
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Có bao nhiêu tài liệu thuộc loại Quy trình?" });
  expect(response.body.data).toMatchObject({ total_documents: 1, answer: "Có 1 tài liệu thuộc danh mục “Quy trình” bạn được phép xem." });
});

test("counts documents assigned to Biểu mẫu by name or code without reading document content", async () => {
  const { app, repository, masterData, userAToken, userBToken, llm, embeddings, chats } = await fixture();
  const formCategory = "64d000000000000000000009";
  masterData.categories.push({ ...masterData.categories[0]!, id: formCategory, name: "Biểu mẫu", code: "BM.01" });
  repository.documents[0]!.category_id = formCategory;
  repository.documents[1]!.category_id = formCategory;
  repository.documents.push(
    { ...repository.documents[0]!, id: "64c000000000000000000003", status: "PENDING" },
    { ...repository.documents[0]!, id: "64c000000000000000000004", category_id: category, title: "Biểu mẫu" },
  );
  const ask = (token: string, question: string, filters?: object) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${token}`).send({ question, ...(filters ? { filters } : {}) });
  const question = "Hiện tại hệ thống có bao nhiêu tài liệu nừm trong danh mục biểu mẫu?";
  expect((await request(app).post("/api/v1/rag/query").send({ question })).status).toBe(401);
  expect((await ask(userAToken, question, { category_id: "invalid" })).status).toBe(400);
  for (const variant of [question, "Có bao nhiêu tài liệu là biểu mẫu?", "Danh mục BM.01 có bao nhiêu tài liệu?", "Danh mục ‘ Biểu mẫu ’ có bao nhiêu tài liệu  tất cả vậy ?", question]) {
    const result = await ask(userAToken, variant);
    expect(result.body.data).toMatchObject({ status: "CATALOG", total_documents: 1, answer: "Có 1 tài liệu thuộc danh mục “Biểu mẫu” bạn được phép xem.", documents: [], citations: [] });
  }
  expect((await ask(userBToken, question)).body.data.total_documents).toBe(2);
  expect((await ask(userAToken, question, { document_ids: [repository.documents[1]!.id] })).body.data.total_documents).toBe(0);
  expect((await ask(userAToken, question, { category_id: formCategory.toUpperCase() })).body.data.total_documents).toBe(1);
  expect((await ask(userAToken, question, { category_id: category })).body.data.total_documents).toBe(0);
  expect((await ask(userAToken, "Có bao nhiêu tài liệu trong danh mục không tồn tại?")).body.data).toMatchObject({ status: "CATALOG", total_documents: 0 });
  expect(repository.candidateCalls).toEqual([]);
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
  expect(llm.complete).not.toHaveBeenCalled();
  expect(chats.records.every((record) => !record.answer?.includes("Biểu mẫu"))).toBe(true);
});

test("answers a general question without retrieving documents and requires authentication", async () => {
  const { app, repository, llm, embeddings, userAToken } = await fixture();
  const question = "Vì sao bầu trời có màu xanh?";
  expect((await request(app).post("/api/v1/rag/query").send({ question })).status).toBe(401);
  expect(llm.complete).not.toHaveBeenCalled();
  llm.complete.mockResolvedValueOnce(JSON.stringify({ status: "ANSWERED", answer: "Do tán xạ ánh sáng trong khí quyển." }));
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question });
  expect(response.body.data).toMatchObject({ status: "CONVERSATION", answer: "Do tán xạ ánh sáng trong khí quyển.", citations: [] });
  expect(repository.candidateCalls).toHaveLength(0);
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
  expect(llm.complete).toHaveBeenCalledTimes(1);
});

test("falls back to permitted documents after a general refusal and returns no context without evidence", async () => {
  const { app, repository, llm, embeddings, userAToken } = await fixture();
  repository.chunks.length = 0;
  llm.complete.mockResolvedValueOnce(JSON.stringify({ status: "NEEDS_RAG" }));
  const response = await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời tiết hôm nay thế nào?" });
  expect(response.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(repository.candidateCalls).toEqual([["64c000000000000000000001"], ["64c000000000000000000001"]]);
  expect(embeddings.embedBatch).toHaveBeenCalledTimes(1);
  expect(llm.complete).toHaveBeenCalledTimes(1);
});

test("routes a workplace question to RAG even when it follows a conversation reply", async () => {
  const { app, llm, userAToken } = await fixture();
  const ask = (body: object) => request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send(body);
  const greeting = await ask({ question: "Xin chào", session_id: "workplace" });
  expect(greeting.body.data.status).toBe("CONVERSATION");
  const answer = await ask({ question: "Thủ tục xin nghỉ phép", session_id: "workplace", context_chat_id: greeting.body.data.chat_id });
  expect(answer.body.data).toMatchObject({ status: "COMPLETED", citations: [expect.objectContaining({ document_id: "64c000000000000000000001" })] });
  expect(llm.complete).toHaveBeenCalledTimes(1);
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
  { question: "x".repeat(3001) },
  { question: "   " },
  { question: "x", context_chat_id: "64f000000000000000000001" },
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

test("rejects unexpected query parameters rather than silently ignoring them", async () => {
  const { app, userAToken } = await fixture();
  const response = await request(app).post("/api/v1/rag/query?user_id=64a000000000000000000002").set("authorization", `Bearer ${userAToken}`).send({ question: "Có bao nhiêu loại tài liệu?" });
  expect(response.status).toBe(400);
});

test("repeated RAG requests are rate limited", async () => {
  const { app, userAToken } = await fixture(1);
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời hạn?" })).status).toBe(200);
  expect((await request(app).post("/api/v1/rag/query").set("authorization", `Bearer ${userAToken}`).send({ question: "Thời hạn?" })).status).toBe(429);
});
