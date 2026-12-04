import { HistoryService } from "../../src/domain/history/HistoryService";
import type { AdminMetrics, ChatHistoryRepository, ChatListQuery, FeedbackInput, FeedbackRecord, FeedbackRepository, MetricsRepository, MetricsPeriodDays, StoredChatRecord } from "../../src/domain/history/types";
import type { UserRecord } from "../../src/domain/auth/types";
import type { AuthorizedDocumentFilters, SearchCandidate, SearchDocument, SearchRepository } from "../../src/domain/search/types";
import { InMemoryAudits } from "../helpers/inMemoryAuth";

const now = new Date("2026-09-20T10:00:00.000Z");
const user: UserRecord = { id: "64a000000000000000000001", username: "user", password_hash: "hash", display_name: "User", role: "USER", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
const other: UserRecord = { ...user, id: "64a000000000000000000002", username: "other" };
const admin: UserRecord = { ...user, id: "64a000000000000000000003", username: "admin", role: "ADMIN" };
const docId = "64c000000000000000000001";
const chat = (id: string, owner = user.id): StoredChatRecord => ({ id, session_id: "session", user_id: owner, question: "Câu hỏi", answer: "Câu trả lời", status: "COMPLETED", retrieved_chunk_ids: ["64e000000000000000000001"], citations: [{ document_id: docId, document_title: "Tài liệu", chunk_id: "64e000000000000000000001", excerpt: "Nguồn" }], retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" }, latency_ms: 10, created_at: now, expires_at: new Date("2026-12-19T10:00:00.000Z") });

class Chats implements ChatHistoryRepository {
  constructor(readonly records = [chat("64f000000000000000000001"), chat("64f000000000000000000002", other.id), chat("64f000000000000000000003", admin.id)]) {}
  async list(query: ChatListQuery & { owner_user_id?: string }) { const matches = this.records.filter((record) => (!query.owner_user_id || record.user_id === query.owner_user_id) && (!query.session_id || record.session_id === query.session_id)); return { chats: matches.slice((query.page - 1) * query.limit, query.page * query.limit), total: matches.length }; }
  async findById(id: string) { return this.records.find((record) => record.id === id) ?? null; }
}
class Feedback implements FeedbackRepository {
  records: FeedbackRecord[] = [];
  async ensureIndexes() {}
  async upsert(input: FeedbackInput, userId: string) { const existing = this.records.find((record) => record.chat_id === input.chat_id && record.user_id === userId); const record: FeedbackRecord = { ...input, id: existing?.id ?? "650000000000000000000001", user_id: userId, created_at: existing?.created_at ?? now, updated_at: now }; if (existing) Object.assign(existing, record); else this.records.push(record); return record; }
}
class Metrics implements MetricsRepository { async getMetrics(periodDays: MetricsPeriodDays = 30): Promise<AdminMetrics> { return { documents_by_status: { PENDING: 1, PROCESSING: 0, READY: 2, FAILED: 1 }, total_users: 3, total_queries: 2, feedback: { helpful: 1, not_helpful: 0 }, document_readership: { period_days: periodDays, unique_readers: 0, documents_viewed: 0, popular_documents: [] } }; } }
class Search implements SearchRepository {
  readable = true;
  async ensureIndexes() {}
  async findAuthorizedDocuments(_user: UserRecord, _filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> { return this.readable ? [{ id: docId, title: "Tài liệu" }] : []; }
  async keywordCandidates(): Promise<SearchCandidate[]> { return []; }
  async vectorCandidates(): Promise<SearchCandidate[]> { return []; }
  async countIdentifierOccurrences() { return 0; }
}

function fixture() { const chats = new Chats(); const feedback = new Feedback(); const metrics = new Metrics(); const search = new Search(); const audits = new InMemoryAudits(); return { service: new HistoryService(chats, feedback, metrics, search, audits), chats, feedback, search, audits }; }

test("does not display old answer text as current evidence after replacing the original file", async () => {
  const f = fixture();
  jest.spyOn(f.search, "findAuthorizedDocuments").mockResolvedValue([{ id: docId, title: "Updated document", file_revision: 1, file_updated_at: new Date(now.getTime() + 1000) }]);
  const result = await f.service.list({ page: 1, limit: 20 }, user, "version-request");
  expect(result.chats[0]).toMatchObject({ citations: [], citations_unavailable: true });
  expect(result.chats[0]?.answer).not.toBe("Câu trả lời");
});

test("lists only the user's history and hides citations after access is revoked", async () => {
  const { service, search } = fixture();
  const own = await service.list({ page: 1, limit: 20 }, user, "request-1");
  expect(own.total).toBe(1); expect(own.chats[0]?.citations).toHaveLength(1);
  search.readable = false;
  const revoked = await service.list({ page: 1, limit: 20 }, user, "request-2");
  expect(revoked.chats[0]).toMatchObject({ question: "Câu hỏi", answer: "Câu trả lời không còn khả dụng vì trạng thái hoặc quyền truy cập nguồn đã thay đổi.", citations: [], citations_unavailable: true });
});

test("keeps source-free social replies available in history without document access", async () => {
  const { service, chats, search } = fixture();
  Object.assign(chats.records[0]!, { status: "CONVERSATION", answer: "Xin chào! Tôi có thể giúp gì cho bạn?", citations: [], retrieved_chunk_ids: [] });
  search.readable = false;
  const result = await service.get(chats.records[0]!.id, user, "request");
  expect(result.answer).toContain("Xin chào!"); expect(result.citations_unavailable).toBe(false); expect(result.status).toBe("CONVERSATION");
});

test("returns not found for another user's chat and forbids user_id filtering", async () => {
  const { service } = fixture();
  await expect(service.get("64f000000000000000000002", user, "request")).rejects.toMatchObject({ statusCode: 404 });
  await expect(service.list({ page: 1, limit: 20, user_id: other.id }, user, "request")).rejects.toMatchObject({ statusCode: 403 });
});

test("hides the answer if an uncited context document is no longer readable", async () => {
  const { service, chats } = fixture();
  chats.records[0]!.answer_document_ids = [docId, "64c000000000000000000002"];
  const response = await service.get(chats.records[0]!.id, user, "request");
  expect(response.citations).toHaveLength(1);
  expect(response.citations_unavailable).toBe(true);
  expect(response.answer).toContain("không còn khả dụng");
  expect(response).not.toHaveProperty("answer_document_ids");
});

test.each(["CONVERSATION", "CATALOG", "NO_CONTEXT"] as const)("hides semantic-history provenance after revocation for %s", async (status) => {
  const { service, chats } = fixture();
  const record = chats.records[0]!;
  record.status = status; record.citations = []; record.retrieved_chunk_ids = [];
  record.answer_document_ids = ["64c000000000000000000002"];
  record.answer = "PRIVATE_DERIVED_HISTORY";
  const result = await service.get(record.id, user, "request");
  expect(result.citations_unavailable).toBe(true);
  expect(result.answer).not.toContain("PRIVATE_DERIVED_HISTORY");
});

test("hides relation excerpts and answers when the related document loses access", async () => {
  const { service, chats } = fixture();
  const stored = chats.records[0]!;
  stored.answer_document_ids = [docId, "64c000000000000000000002"];
  stored.retrieved_chunk_ids = [];
  stored.citations = [{ document_id: docId, document_title: "Nguồn", chunk_id: null, source_kind: "RELATION", related_document_id: "64c000000000000000000002", excerpt: "TÊN ĐÍCH NHẠY CẢM" }];
  const result = await service.get(stored.id, user, "request");
  expect(result.citations).toEqual([]);
  expect(result.citations_unavailable).toBe(true);
  expect(result.answer).toContain("không còn khả dụng");
  expect(JSON.stringify(result)).not.toContain("TÊN ĐÍCH NHẠY CẢM");
});

test("Admin sees only their own history and own detail is audited", async () => {
  const { service, audits } = fixture();
  const own = await service.list({ page: 1, limit: 20 }, admin, "request-admin-list");
  expect(own.total).toBe(1);
  expect(own.chats[0]?.id).toBe("64f000000000000000000003");
  await expect(service.get("64f000000000000000000002", admin, "request-admin-other")).rejects.toMatchObject({ statusCode: 404 });
  await expect(service.list({ page: 1, limit: 20, user_id: other.id }, admin, "request-admin-filter")).rejects.toMatchObject({ statusCode: 403 });
  await service.get("64f000000000000000000003", admin, "request-admin-detail");
  expect(audits.entries.at(-1)).toMatchObject({ actor_user_id: admin.id, action: "CHAT_HISTORY_DETAIL_VIEWED", resource_id: "64f000000000000000000003", request_id: "request-admin-detail", metadata: { target_scope: admin.id } });
  expect(JSON.stringify(audits.entries)).not.toContain("Câu hỏi");
});

test("normalizes feedback and prevents Admin from responding for a user", async () => {
  const { service, feedback } = fixture();
  const result = await service.upsertFeedback({ chat_id: "64f000000000000000000001", rating: "NOT_HELPFUL", reason: "OTHER", comment: "  Thiếu biểu mẫu  " }, user);
  expect(result).toMatchObject({ rating: "NOT_HELPFUL", reason: "OTHER", comment: "Thiếu biểu mẫu" });
  expect(feedback.records).toHaveLength(1);
  await expect(service.upsertFeedback({ chat_id: "64f000000000000000000001", rating: "HELPFUL" }, admin)).rejects.toMatchObject({ statusCode: 404 });
});

test("Admin can rate own answer with the same upsert behavior as a User", async () => {
  const { service, feedback } = fixture();
  const input = { chat_id: "64f000000000000000000003", rating: "HELPFUL" as const };
  const first = await service.upsertFeedback(input, admin);
  const updated = await service.upsertFeedback({ ...input, rating: "NOT_HELPFUL", reason: "OTHER", comment: "  Cần rõ hơn  " }, admin);
  expect(first.user_id).toBe(admin.id); expect(updated.id).toBe(first.id); expect(updated.comment).toBe("Cần rõ hơn"); expect(feedback.records).toHaveLength(1);
});

test("returns metrics only to Admin", async () => {
  const { service } = fixture();
  await expect(service.adminMetrics(user)).rejects.toMatchObject({ statusCode: 403 });
  await expect(service.adminMetrics(admin)).resolves.toMatchObject({ total_users: 3, total_queries: 2, feedback: { helpful: 1 } });
  await expect(service.adminMetrics(admin, 7)).resolves.toMatchObject({ document_readership: { period_days: 7 } });
  await expect(service.adminMetrics(user, 365)).rejects.toMatchObject({ statusCode: 403 });
});
