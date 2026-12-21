import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import type { AdminMetrics, ChatHistoryRepository, ChatListQuery, FeedbackInput, FeedbackRecord, FeedbackRepository, MetricsRepository, MetricsPeriodDays, StoredChatRecord } from "../../src/domain/history/types";
import type { AuthorizedDocumentFilters, SearchCandidate, SearchDocument, SearchRepository } from "../../src/domain/search/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const secret = "integration-history-secret-at-least-32-characters";
const departmentA = "64b000000000000000000001";
const departmentB = "64b000000000000000000002";
const docA = "64c000000000000000000001";
const docB = "64c000000000000000000002";
const userAId = "64a000000000000000000001";
const userBId = "64a000000000000000000002";
const adminId = "64a000000000000000000003";

function makeChat(id: string, userId: string, createdAt: Date, documentId: string): StoredChatRecord { return { id, session_id: userId === userAId ? "session-a" : "session-b", user_id: userId, question: `Câu hỏi ${id.slice(-1)}`, answer: "Câu trả lời", status: "COMPLETED", retrieved_chunk_ids: ["64e000000000000000000001"], citations: [{ document_id: documentId, document_title: documentId === docA ? "Tài liệu A" : "Tài liệu B", chunk_id: "64e000000000000000000001", excerpt: documentId === docA ? "Nguồn A" : "Nguồn B" }], retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" }, latency_ms: 20, created_at: createdAt, expires_at: new Date(createdAt.getTime() + 90 * 86_400_000) }; }

class Chats implements ChatHistoryRepository {
  records = [makeChat("64f000000000000000000001", userAId, new Date("2026-09-20T10:00:00Z"), docA), makeChat("64f000000000000000000002", userAId, new Date("2026-09-20T10:00:00Z"), docB), makeChat("64f000000000000000000003", userBId, new Date("2026-09-19T10:00:00Z"), docB), makeChat("64f000000000000000000004", adminId, new Date("2026-09-21T10:00:00Z"), docA)];
  async list(query: ChatListQuery & { owner_user_id?: string }) { const matches = this.records.filter((chat) => (!query.owner_user_id || chat.user_id === query.owner_user_id) && (!query.session_id || chat.session_id === query.session_id)).sort((a, b) => b.created_at.getTime() - a.created_at.getTime() || b.id.localeCompare(a.id)); return { chats: matches.slice((query.page - 1) * query.limit, query.page * query.limit), total: matches.length }; }
  async findById(id: string) { return this.records.find((chat) => chat.id === id) ?? null; }
  async listSessions(query: ChatListQuery & { owner_user_id: string }) {
    const owned = this.records.filter((chat) => chat.user_id === query.owner_user_id && chat.expires_at > new Date() && (!query.session_id || chat.session_id === query.session_id)).sort((a, b) => a.created_at.getTime() - b.created_at.getTime() || a.id.localeCompare(b.id));
    const grouped = new Map<string, { session_id: string; title: string; turn_count: number; created_at: Date; updated_at: Date }>();
    for (const chat of owned) {
      const group = grouped.get(chat.session_id);
      if (group) { group.turn_count += 1; group.updated_at = chat.created_at; }
      else grouped.set(chat.session_id, { session_id: chat.session_id, title: chat.question, turn_count: 1, created_at: chat.created_at, updated_at: chat.created_at });
    }
    const sessions = [...grouped.values()].sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime() || a.session_id.localeCompare(b.session_id));
    return { sessions: sessions.slice((query.page - 1) * query.limit, query.page * query.limit), total: sessions.length };
  }
}
class Feedbacks implements FeedbackRepository {
  records: FeedbackRecord[] = [];
  async ensureIndexes() {}
  async upsert(input: FeedbackInput, userId: string) { let record = this.records.find((item) => item.chat_id === input.chat_id && item.user_id === userId); const now = new Date(); if (!record) { record = { ...input, id: "650000000000000000000001", user_id: userId, created_at: now, updated_at: now }; this.records.push(record); } else Object.assign(record, input, { updated_at: now }); return record; }
}
class Metrics implements MetricsRepository { async getMetrics(periodDays: MetricsPeriodDays = 30): Promise<AdminMetrics> { return { documents_by_status: { PENDING: 1, PROCESSING: 1, READY: 2, FAILED: 1 }, total_users: 3, total_queries: 4, feedback: { helpful: 1, not_helpful: 2 }, document_readership: { period_days: periodDays, unique_readers: 2, documents_viewed: 1, popular_documents: [{ document_id: docA, title: "Document A", document_code: null, file_type: "PDF", viewer_count: 2, last_opened_at: "2026-10-22T00:00:00.000Z" }] } }; } }
class Search implements SearchRepository {
  async ensureIndexes() {}
  async findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> { const allowed = user.role === "ADMIN" ? [docA, docB] : user.id === userAId ? [docA] : [docB]; return allowed.filter((id) => !filters.document_ids || filters.document_ids.includes(id)).map((id) => ({ id, title: id === docA ? "Tài liệu A" : "Tài liệu B" })); }
  async keywordCandidates(): Promise<SearchCandidate[]> { return []; }
  async vectorCandidates(): Promise<SearchCandidate[]> { return []; }
  async countIdentifierOccurrences() { return 0; }
}

async function fixture() {
  const now = new Date();
  const users: UserRecord[] = [
    { id: userAId, username: "usera", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User A", role: "USER", department_id: departmentA, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: userBId, username: "userb", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User B", role: "USER", department_id: departmentB, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: adminId, username: "admin", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const chats = new Chats(); const feedback = new Feedbacks(); const metrics = new Metrics(); const search = new Search(); const audits = new InMemoryAudits();
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentA, departmentB]), audits, masterData: new InMemoryMasterData(), searchRepository: search, embeddingProvider: { embedBatch: async () => [Array(10).fill(0)] }, historyRepository: chats, feedbackRepository: feedback, metricsRepository: metrics, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "usera" | "userb" | "admin") => (await request(app).post("/api/v1/auth/login").send({ username, password: "UserPass123!" })).body.data.access_token as string;
  return { app, chats, feedback, audits, userAToken: await login("usera"), userBToken: await login("userb"), adminToken: await login("admin") };
}

test("history endpoints require authentication", async () => { const { app } = await fixture(); expect((await request(app).get("/api/v1/chats")).status).toBe(401); expect((await request(app).get("/api/v1/chats/64f000000000000000000001")).status).toBe(401); });

test("groups history into owner-scoped sessions before pagination and keeps the original title after replies", async () => {
  const { app, chats, userAToken, adminToken } = await fixture();
  const now = new Date();
  for (const row of chats.records) row.expires_at = new Date(now.getTime() + 86400000);
  chats.records[2]!.session_id = "session-a";
  const get = () => request(app).get("/api/v1/chat-sessions?limit=1").set("authorization", `Bearer ${userAToken}`);
  const first = await get();
  expect(first.body.meta).toMatchObject({ total: 1, total_pages: 1 });
  expect(first.body.data).toEqual([expect.objectContaining({ session_id: "session-a", title: "Câu hỏi 1", turn_count: 2 })]);
  const reply = makeChat("64f000000000000000000005", userAId, now, docA);
  chats.records.push(reply);
  const second = await get();
  expect(second.body.meta.total).toBe(1);
  expect(second.body.data[0]).toMatchObject({ title: "Câu hỏi 1", turn_count: 3 });
  const newChat = { ...reply, id: "64f000000000000000000006", session_id: "new-session", question: "Cuộc trò chuyện mới" };
  chats.records.push(newChat);
  expect((await get()).body.meta).toMatchObject({ total: 2, total_pages: 2 });
  const detail = await request(app).get("/api/v1/chats?session_id=session-a").set("authorization", `Bearer ${userAToken}`);
  expect(detail.body.data).toHaveLength(3);
  expect(detail.body.data.every((chat: { session_id: string }) => chat.session_id === "session-a")).toBe(true);
  expect((await request(app).get("/api/v1/chat-sessions").set("authorization", `Bearer ${adminToken}`)).body.meta.total).toBe(1);
});

test("session summaries enforce authentication and query validation and exclude expired sessions", async () => {
  const { app, chats, userAToken } = await fixture();
  expect((await request(app).get("/api/v1/chat-sessions")).status).toBe(401);
  expect((await request(app).get("/api/v1/chat-sessions?page=0").set("authorization", `Bearer ${userAToken}`)).status).toBe(400);
  expect((await request(app).get(`/api/v1/chat-sessions?user_id=${userBId}`).set("authorization", `Bearer ${userAToken}`)).status).toBe(403);
  for (const row of chats.records) row.expires_at = new Date(0);
  expect((await request(app).get("/api/v1/chat-sessions").set("authorization", `Bearer ${userAToken}`)).body.data).toEqual([]);
  expect((await request(app).get("/api/v1/chat-sessions?session_id=missing").set("authorization", `Bearer ${userAToken}`)).body.data).toEqual([]);
});

test("User sees only own stable history and revoked citations are hidden", async () => {
  const { app, userAToken } = await fixture();
  const response = await request(app).get("/api/v1/chats?limit=1").set("authorization", `Bearer ${userAToken}`);
  expect(response.status).toBe(200); expect(response.body.meta).toMatchObject({ total: 2, total_pages: 2 }); expect(response.body.data[0].id).toBe("64f000000000000000000002");
  expect(response.body.data[0]).toMatchObject({ citations: [], citations_unavailable: true }); expect(JSON.stringify(response.body)).not.toContain("Tài liệu B");
  expect((await request(app).get(`/api/v1/chats?user_id=${userBId}`).set("authorization", `Bearer ${userAToken}`)).status).toBe(403);
});

test("Admin history is private to the Admin account, including list and detail", async () => {
  const { app, audits, userAToken, adminToken } = await fixture();
  expect((await request(app).get("/api/v1/chats/64f000000000000000000003").set("authorization", `Bearer ${userAToken}`)).status).toBe(404);
  const adminList = await request(app).get("/api/v1/chats").set("authorization", `Bearer ${adminToken}`);
  expect(adminList.status).toBe(200);
  expect(adminList.body.meta.total).toBe(1);
  expect(adminList.body.data.map((chat: { id: string }) => chat.id)).toEqual(["64f000000000000000000004"]);
  expect(JSON.stringify(adminList.body)).not.toContain("Câu hỏi 3");
  expect((await request(app).get(`/api/v1/chats?user_id=${userBId}`).set("authorization", `Bearer ${adminToken}`)).status).toBe(403);
  expect((await request(app).get("/api/v1/chats/64f000000000000000000003").set("authorization", `Bearer ${adminToken}`)).status).toBe(404);
  const adminResponse = await request(app).get("/api/v1/chats/64f000000000000000000004").set("authorization", `Bearer ${adminToken}`);
  expect(adminResponse.status).toBe(200); expect(adminResponse.body.data.citations).toHaveLength(1);
  expect(audits.entries.at(-1)).toMatchObject({ action: "CHAT_HISTORY_DETAIL_VIEWED", actor_user_id: adminId, resource_id: "64f000000000000000000004", metadata: { target_scope: adminId } });
});

test.each([
  { chat_id: "bad", rating: "HELPFUL" },
  { chat_id: "64f000000000000000000001", rating: "UNKNOWN" },
  { chat_id: "64f000000000000000000001", rating: "NOT_HELPFUL" },
  { chat_id: "64f000000000000000000001", rating: "HELPFUL", reason: "IRRELEVANT" },
  { chat_id: "64f000000000000000000001", rating: "NOT_HELPFUL", reason: "OTHER", comment: "   " },
])("rejects invalid feedback %#", async (body) => { const { app, userAToken } = await fixture(); expect((await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userAToken}`).send(body)).status).toBe(400); });

test("feedback create/update is idempotent under duplicate submissions and enforces ownership", async () => {
  const { app, feedback, userAToken, userBToken, adminToken } = await fixture();
  const body = { chat_id: "64f000000000000000000001", rating: "HELPFUL" };
  const [first, second] = await Promise.all([request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userAToken}`).send(body), request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userAToken}`).send(body)]);
  expect(first.status).toBe(200); expect(second.status).toBe(200); expect(first.body.data.id).toBe(second.body.data.id); expect(feedback.records).toHaveLength(1);
  const updated = await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userAToken}`).send({ chat_id: body.chat_id, rating: "NOT_HELPFUL", reason: "OTHER", comment: "Thiếu biểu mẫu" });
  expect(updated.body.data).toMatchObject({ rating: "NOT_HELPFUL", reason: "OTHER", comment: "Thiếu biểu mẫu" });
  expect((await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userBToken}`).send(body)).status).toBe(404);
  expect((await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${adminToken}`).send(body)).status).toBe(404);
  expect((await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userAToken}`).send({ ...body, chat_id: "64f000000000000000000099" })).status).toBe(404);
});

test("Admin rates own answers, updates feedback idempotently and cannot rate on behalf of a User", async () => {
  const { app, feedback, adminToken, userAToken } = await fixture();
  const body = { chat_id: "64f000000000000000000004", rating: "HELPFUL" };
  const first = await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${adminToken}`).send(body);
  expect(first.status).toBe(200); expect(first.body.data.user_id).toBe(adminId);
  const updated = await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${adminToken}`).send({ ...body, rating: "NOT_HELPFUL", reason: "OTHER", comment: "Cần giải thích rõ hơn" });
  expect(updated.status).toBe(200); expect(updated.body.data.id).toBe(first.body.data.id); expect(feedback.records).toHaveLength(1);
  expect((await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${userAToken}`).send(body)).status).toBe(404);
  expect((await request(app).post("/api/v1/feedback").set("authorization", `Bearer ${adminToken}`).send({ ...body, rating: "NOT_HELPFUL", reason: "OTHER" })).status).toBe(400);
  expect((await request(app).post("/api/v1/feedback").send(body)).status).toBe(401);
});

test("dashboard metrics are Admin-only and return document ranking metadata without content", async () => {
  const { app, userAToken, adminToken } = await fixture();
  expect((await request(app).get("/api/v1/admin/metrics")).status).toBe(401);
  expect((await request(app).get("/api/v1/admin/metrics").set("authorization", `Bearer ${userAToken}`)).status).toBe(403);
  const response = await request(app).get("/api/v1/admin/metrics").set("authorization", `Bearer ${adminToken}`);
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.status).toBe(200); expect(response.body.data).toEqual({ documents_by_status: { PENDING: 1, PROCESSING: 1, READY: 2, FAILED: 1 }, total_users: 3, total_queries: 4, feedback: { helpful: 1, not_helpful: 2 }, document_readership: { period_days: 30, unique_readers: 2, documents_viewed: 1, popular_documents: [{ document_id: docA, title: "Document A", document_code: null, file_type: "PDF", viewer_count: 2, last_opened_at: "2026-10-22T00:00:00.000Z" }] } }); expect(JSON.stringify(response.body)).not.toContain("Câu hỏi");
});

test("dashboard rejects unsupported filters and repeated reads do not record opens", async () => {
  const { app, adminToken } = await fixture();
  expect((await request(app).get("/api/v1/admin/metrics?days=invalid").set("authorization", `Bearer ${adminToken}`)).status).toBe(400);
  const first = await request(app).get("/api/v1/admin/metrics").set("authorization", `Bearer ${adminToken}`);
  const second = await request(app).get("/api/v1/admin/metrics").set("authorization", `Bearer ${adminToken}`);
  expect(second.status).toBe(200);
  expect(second.body).toEqual(first.body);
  expect((await request(app).get("/api/v1/admin/metrics/not-a-resource").set("authorization", `Bearer ${adminToken}`)).status).toBe(404);
});

test.each([7, 30, 365])("dashboard accepts the %i-day period and returns the selected range", async (days) => {
  const { app, adminToken, userAToken } = await fixture();
  const path = `/api/v1/admin/metrics?days=${days}`;
  expect((await request(app).get(path)).status).toBe(401);
  expect((await request(app).get(path).set("authorization", `Bearer ${userAToken}`)).status).toBe(403);
  const result = await request(app).get(path).set("authorization", `Bearer ${adminToken}`);
  expect(result.status).toBe(200);
  expect(result.body.data.document_readership.period_days).toBe(days);
  expect(result.headers["cache-control"]).toBe("no-store");
});

test.each(["days=0", "days=1", "days=366", "days=-7", "days=7.5", "days=", "days=1e3", "days=7&days=30", "days=7&extra=true"])("dashboard rejects invalid period query %s", async (query) => {
  const { app, adminToken } = await fixture();
  expect((await request(app).get(`/api/v1/admin/metrics?${query}`).set("authorization", `Bearer ${adminToken}`)).status).toBe(400);
});

test("session mutations validate one action and pass the authenticated owner", async () => {
  const { app, chats, userAToken, adminToken } = await fixture();
  const changeSession = jest.fn(async (owner: string, id: string) => owner === userAId && id === "session-a");
  Object.assign(chats, {changeSession});
  const patch = (token: string, id = "session-a") => request(app).patch("/api/v1/chat-sessions/" + id).set("authorization", "Bearer " + token);
  expect((await request(app).patch("/api/v1/chat-sessions/session-a").send({pinned:true})).status).toBe(401);
  expect((await patch(userAToken).send({title:"  "})).status).toBe(400);
  expect((await patch(userAToken).send({deleted:true,pinned:false})).status).toBe(400);
  expect((await patch(adminToken).send({deleted:true})).status).toBe(404);
  expect((await patch(userAToken,"missing").send({deleted:true})).status).toBe(404);
  expect((await patch(userAToken).send({title:"  Báo cáo  "})).status).toBe(204);
  expect(changeSession).toHaveBeenCalledWith(userAId,"session-a",{title:"Báo cáo"});
});
