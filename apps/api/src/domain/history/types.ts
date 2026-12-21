import type { ChatRecordInput, RagCitation } from "../rag/types";
import type { AdminMetricsDto } from "@document-rag/contracts";

export interface StoredChatRecord extends ChatRecordInput {
  id: string;
  expires_at: Date;
}

export interface ChatListQuery {
  q?: string;
  page: number;
  limit: number;
  session_id?: string;
  user_id?: string;
}

export type SessionChange = { pinned?: boolean; title?: string; deleted?: boolean };

export interface ChatHistoryRepository {
  changeSession?(owner: string, id: string, change: SessionChange): Promise<boolean>;
  listSessions?(query: ChatListQuery & { owner_user_id: string }): Promise<{ sessions: ChatSessionRecord[]; total: number }>;
  list(query: ChatListQuery & { owner_user_id?: string }): Promise<{ chats: StoredChatRecord[]; total: number }>;
  findById(id: string): Promise<StoredChatRecord | null>;
}

export interface ChatSessionRecord {
  pinned?: boolean;
  session_id: string;
  title: string;
  turn_count: number;
  created_at: Date;
  updated_at: Date;
}

export type FeedbackRating = "HELPFUL" | "NOT_HELPFUL";
export type FeedbackReason = "WRONG_SOURCE" | "MISSING_INFORMATION" | "IRRELEVANT" | "OTHER";

export interface FeedbackInput {
  chat_id: string;
  rating: FeedbackRating;
  reason?: FeedbackReason;
  comment?: string;
}

export interface FeedbackRecord extends FeedbackInput {
  id: string;
  user_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface FeedbackRepository {
  ensureIndexes(): Promise<void>;
  upsert(input: FeedbackInput, userId: string, expiresAt: Date): Promise<FeedbackRecord>;
}

export type AdminMetrics = AdminMetricsDto;
export type MetricsPeriodDays = AdminMetricsDto["document_readership"]["period_days"];

export interface MetricsRepository {
  getMetrics(periodDays?: MetricsPeriodDays): Promise<AdminMetrics>;
}

export interface ChatDto {
  id: string;
  session_id: string;
  question: string;
  answer: string | null;
  status: StoredChatRecord["status"];
  citations: RagCitation[];
  citations_unavailable: boolean;
  latency_ms: number;
  created_at: string;
}

export interface FeedbackDto {
  id: string;
  chat_id: string;
  user_id: string;
  rating: FeedbackRating;
  reason: FeedbackReason | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
}
