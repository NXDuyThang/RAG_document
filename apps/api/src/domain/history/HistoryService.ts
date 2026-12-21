import { hasStaleFileSources } from "../rag/sourceVersions";
import { DependencyUnavailableError, ForbiddenError } from "../../common/errors/httpErrors";
import { NotFoundError } from "../../common/errors/AppError";
import type { AuditRepository, UserRecord } from "../auth/types";
import type { SearchRepository } from "../search/types";
import { answerDocumentIds } from "../rag/answerSources";
import type { AdminMetrics, ChatDto, ChatHistoryRepository, ChatListQuery, FeedbackDto, FeedbackInput, FeedbackRepository, MetricsRepository, MetricsPeriodDays, StoredChatRecord } from "./types";

export class HistoryService {
  constructor(
    private readonly chats: ChatHistoryRepository,
    private readonly feedback: FeedbackRepository,
    private readonly metrics: MetricsRepository,
    private readonly search: SearchRepository,
    private readonly audits: AuditRepository,
  ) {}

  async changeSession(id: string, change: import("./types").SessionChange, actor: UserRecord) {
    if (!this.chats.changeSession) throw new DependencyUnavailableError("Không thể cập nhật hội thoại");
    if (!await this.chats.changeSession(actor.id, id, change)) throw new NotFoundError("Không tìm thấy hội thoại");
  }

  async listSessions(query: ChatListQuery, actor: UserRecord, requestId: string) {
    if (query.user_id) throw new ForbiddenError();
    if (!this.chats.listSessions) throw new DependencyUnavailableError("Không thể tải danh sách cuộc trò chuyện");
    const result = await this.chats.listSessions({ ...query, owner_user_id: actor.id });
    if (actor.role === "ADMIN") await this.auditAdminRead(actor, actor.id, requestId, "CHAT_HISTORY_LIST_VIEWED");
    return { sessions: result.sessions.map((session) => ({ ...session, created_at: session.created_at.toISOString(), updated_at: session.updated_at.toISOString() })), total: result.total };
  }

  async list(query: ChatListQuery, actor: UserRecord, requestId: string): Promise<{ chats: ChatDto[]; total: number }> {
    if (query.user_id) throw new ForbiddenError();
    const result = await this.chats.list({ ...query, owner_user_id: actor.id });
    const chats = await this.filterCitations(result.chats, actor);
    if (actor.role === "ADMIN") await this.auditAdminRead(actor, actor.id, requestId, "CHAT_HISTORY_LIST_VIEWED");
    return { chats, total: result.total };
  }

  async get(id: string, actor: UserRecord, requestId: string): Promise<ChatDto> {
    const chat = await this.chats.findById(id);
    if (!chat || chat.user_id !== actor.id) throw new NotFoundError("Không tìm thấy lịch sử hỏi đáp");
    const [dto] = await this.filterCitations([chat], actor);
    if (!dto) throw new NotFoundError("Không tìm thấy lịch sử hỏi đáp");
    if (actor.role === "ADMIN") await this.auditAdminRead(actor, actor.id, requestId, "CHAT_HISTORY_DETAIL_VIEWED", id);
    return dto;
  }

  async upsertFeedback(input: FeedbackInput, actor: UserRecord): Promise<FeedbackDto> {
    const chat = await this.chats.findById(input.chat_id);
    if (!chat || chat.user_id !== actor.id) throw new NotFoundError("Không tìm thấy lượt hỏi đáp");
    const normalized: FeedbackInput = {
      chat_id: input.chat_id,
      rating: input.rating,
      ...(input.rating === "NOT_HELPFUL" && input.reason ? { reason: input.reason } : {}),
      ...(input.comment?.trim() ? { comment: input.comment.trim() } : {}),
    };
    const result = await this.feedback.upsert(normalized, actor.id, chat.expires_at);
    return toFeedbackDto(result);
  }

  async adminMetrics(actor: UserRecord, periodDays: MetricsPeriodDays = 30): Promise<AdminMetrics> {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    return this.metrics.getMetrics(periodDays);
  }

  private async filterCitations(chats: StoredChatRecord[], actor: UserRecord): Promise<ChatDto[]> {
    const sources = await Promise.all(chats.map((chat) => answerDocumentIds(chat, this.search)));
    const documentIds = [...new Set(chats.flatMap((chat, index) => [...(sources[index] ?? []), ...chat.citations.flatMap((citation) => [citation.document_id, ...(citation.related_document_id ? [citation.related_document_id] : [])])]))];
    const readable = documentIds.length ? await this.search.findAuthorizedDocuments(actor, { document_ids: documentIds }) : [];
    const readableIds = new Set(readable.map((document) => document.id));
    return chats.map((chat, index) => {
      const citations = chat.citations.filter((citation) => readableIds.has(citation.document_id) && (!citation.related_document_id || readableIds.has(citation.related_document_id)));
      const staleVersion = hasStaleFileSources(chat, readable, sources[index] ?? []);
      const unavailable = staleVersion || citations.length < chat.citations.length || (sources[index] === null ? chat.status === "COMPLETED" : sources[index]!.some((id) => !readableIds.has(id)));
      return { id: chat.id, session_id: chat.session_id, question: chat.question, answer: staleVersion ? "Tài liệu đã có phiên bản mới. Hãy hỏi lại để nhận câu trả lời theo nội dung hiện tại." : unavailable ? "Câu trả lời không còn khả dụng vì trạng thái hoặc quyền truy cập nguồn đã thay đổi." : chat.answer ?? null, status: chat.status, citations: staleVersion ? [] : citations, citations_unavailable: unavailable, latency_ms: chat.latency_ms, created_at: chat.created_at.toISOString() };
    });
  }

  private auditAdminRead(actor: UserRecord, targetUserId: string, requestId: string, action: string, chatId?: string) {
    return this.audits.write({ actor_user_id: actor.id, action, resource_type: "CHAT", resource_id: chatId, request_id: requestId, outcome: "SUCCESS", metadata: { target_scope: targetUserId }, created_at: new Date() });
  }
}

function toFeedbackDto(input: Awaited<ReturnType<FeedbackRepository["upsert"]>>): FeedbackDto {
  return { id: input.id, chat_id: input.chat_id, user_id: input.user_id, rating: input.rating, reason: input.reason ?? null, comment: input.comment ?? null, created_at: input.created_at.toISOString(), updated_at: input.updated_at.toISOString() };
}
