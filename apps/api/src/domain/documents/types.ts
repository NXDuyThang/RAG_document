import type { AccessLevel, DocumentStatus, FileType, ProcessingProgressDto } from "@document-rag/contracts";
import { ConflictError } from "../../common/errors/httpErrors";
import { INITIAL_DOCUMENT_VERSION } from "@document-rag/contracts";

export interface DocumentFileVersion {
  revision: number; version?: string; original_file_name: string; storage_key: string;
  file_type: FileType; mime_type: string; file_size: number; checksum_sha256: string;
  uploaded_at: Date; uploaded_by: string; replaced_at?: Date;
  archived_access?: Pick<DocumentRecord, "department_id" | "access_level" | "allowed_department_ids" | "allowed_user_ids">;
}
export interface DocumentFileReplacement {
  version: string; original_file_name: string; storage_key: string; file_type: FileType;
  mime_type: string; file_size: number; checksum_sha256: string; uploaded_at: Date; uploaded_by: string;
}
export interface DocumentRecord {
  id: string; document_code?: string; title: string; description?: string;
  validity?: import("@document-rag/contracts").DocumentValidity | null;
  original_file_name: string; storage_key: string; file_type: FileType; mime_type: string;
  file_size: number; checksum_sha256: string; category_id: string; department_id: string;
  access_level: AccessLevel; allowed_department_ids: string[]; allowed_user_ids: string[];
  version?: string; status: DocumentStatus; processing_attempts: number;
  submitted_at?: Date; reviewed_at?: Date; reviewed_by?: string; review_reason?: string;
  review_decision?: "APPROVED" | "REJECTED" | "WITHDRAWN";
  submission_history?: { action: "APPROVED" | "REJECTED" | "WITHDRAWN" | "RESUBMITTED"; actor_user_id: string; at: Date; reason?: string }[];
  file_revision?: number; file_updated_at?: Date; file_uploaded_by?: string; file_versions?: DocumentFileVersion[];
  processing_lease_id?: string; processing_lease_expires_at?: Date; processing_started_at?: Date; processing_completed_at?: Date;
  processing_error?: { code: string; message: string }; chunk_count: number; created_by: string;
  embedding_model?: string;
  processing_fingerprint?: string;
  processing_progress?: ProcessingProgressDto;
  processing_recoveries?: number;
  processing_resume?: boolean;
  processing_checkpoint_attempt?: number;
  processing_source?: "ORIGINAL" | "CONTENT";
  content_revision?: number;
  indexed_content_revision?: number;
  ai_summary?: string;
  ai_summary_status?: "PENDING" | "READY" | "FAILED" | "DISABLED";
  ai_summary_model?: string;
  ai_summary_content_revision?: number;
  ai_summary_updated_at?: Date;
  ai_summary_error?: { code: string; message: string };
  ai_summary_lease_id?: string;
  ai_summary_lease_expires_at?: Date;
  ai_summary_attempts?: number;
  created_at: Date; updated_at: Date; deleted_at?: Date; deleted_by?: string; cleanup_pending?: boolean;
  cleanup_error?: { code: string; message: string };
}
export type DocumentSortField = "updated_at" | "created_at" | "title";
export type SortOrder = "asc" | "desc";
export interface DocumentListFilter { personal_view?: "bookmarks" | "following"; page: number; limit: number; query?: string; search_by?: "title" | "title_or_code"; department_id?: string; category_id?: string; status?: DocumentStatus; file_type?: FileType; file_types?: FileType[]; access_level?: AccessLevel; created_from?: Date; created_to?: Date; sort_by?: DocumentSortField; sort_order?: SortOrder }
export class DocumentCodeConflictError extends ConflictError {
  constructor() { super("Mã tài liệu đã tồn tại"); }
}

export const submissionOnlyStatuses = ["PENDING_REVIEW", "REJECTED", "WITHDRAWN"] as const;

export interface SubmissionFilters { query?: string; department_id?: string; sender?: string }
export interface SubmissionList {
  documents: DocumentRecord[];
  total: number;
  counts?: Partial<Record<DocumentStatus | "ALL", number>>;
}

export interface DocumentRepository {
  ensureIndexes(): Promise<void>; list(filter: DocumentListFilter, accessFilter: Record<string, unknown>, ownerId?: string): Promise<{ documents: DocumentRecord[]; total: number }>;
  findById(id: string): Promise<DocumentRecord | null>; findByCode(code: string): Promise<DocumentRecord | null>; create(record: Omit<DocumentRecord, "id">): Promise<DocumentRecord>;
  update(id: string, values: Partial<DocumentRecord>): Promise<DocumentRecord | null>; softDelete(id: string, actor: string): Promise<DocumentRecord | null>;
  retryFailed(id: string): Promise<DocumentRecord | null>; completeCleanup(id: string): Promise<void>;
  failCleanup(id: string, error: { code: string; message: string }): Promise<void>; cleanupResources(id: string): Promise<void>;
  replaceFileVersion?(previous: DocumentRecord, replacement: DocumentFileReplacement): Promise<DocumentRecord | null>;
  listSubmissions?(ownerId: string | undefined, page: number, limit: number, readable?: Record<string, unknown>, status?: DocumentStatus, filters?: SubmissionFilters): Promise<SubmissionList>;
  updateSubmission?(previous: DocumentRecord, values: Partial<DocumentRecord>): Promise<DocumentRecord | null>;
}
export interface RecentlyOpenedRepository {
  ensureIndexes(): Promise<void>;
  recordOpen(userId: string, documentId: string, openedAt: Date): Promise<void>;
  listRecent(userId: string, limit: number, accessFilter: Record<string, unknown>): Promise<Array<{ document: DocumentRecord; opened_at: Date }>>;
}
export interface DocumentBookmarkRepository {
  ensureIndexes(): Promise<void>;
  add(userId: string, documentId: string, bookmarkedAt: Date): Promise<void>;
  remove(userId: string, documentId: string): Promise<void>;
  list(userId: string, limit: number, accessFilter: Record<string, unknown>): Promise<Array<{ document: DocumentRecord; bookmarked_at: Date }>>;
}
const vietnamCalendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
export function publicationDay(date: Date) { return vietnamCalendar.format(date); }

export function documentPeriod(d: DocumentRecord) {
  if (["PENDING_REVIEW", "REJECTED", "WITHDRAWN"].includes(d.status)) return null;
  if (d.validity?.from) return d.validity;
  const published = d.submitted_at ? d.reviewed_at : d.created_at;
  if (!published) return d.validity ?? null;
  const from = publicationDay(published);
  if (d.validity?.until && d.validity.until < from) return d.validity;
  return { from, until: d.validity?.until ?? null };
}

export function toDocumentDto(d: DocumentRecord, includeAdminFields = false, includeReviewFields = includeAdminFields) {
  const summaryIsCurrent = d.status === "READY";
  const summaryIsReady = summaryIsCurrent && d.ai_summary_status === "READY";

  return {
    id: d.id,
    document_code: d.document_code ?? null,
    title: d.title,
    description: d.description ?? null,
    validity: documentPeriod(d),
    original_file_name: d.original_file_name,
    file_type: d.file_type,
    mime_type: d.mime_type,
    file_size: d.file_size,
    checksum_sha256: d.checksum_sha256,
    category_id: d.category_id,
    department_id: d.department_id,
    access_level: d.access_level,
    ...(includeAdminFields
      ? {
          allowed_department_ids: d.allowed_department_ids,
          allowed_user_ids: d.allowed_user_ids,
          processing_attempts: d.processing_attempts,
          processing_progress: d.status === "PENDING" ? null : d.processing_progress ?? null,
          processing_error: d.processing_error ?? null,
          ai_summary_error: summaryIsCurrent ? d.ai_summary_error ?? null : null,
        }
      : {}),
    version: d.version ?? ((d.file_revision ?? 0) === 0 ? INITIAL_DOCUMENT_VERSION : null),
    status: d.status,
    ...(includeReviewFields && d.submitted_at ? { submitted_at: d.submitted_at.toISOString(), reviewed_at: d.reviewed_at?.toISOString() ?? null, reviewed_by: d.reviewed_by ?? null, review_reason: d.review_reason ?? null, review_decision: d.review_decision ?? null, submission_history: (d.submission_history ?? []).map(e => ({ ...e, at: e.at.toISOString() })) } : {}),
    chunk_count: d.chunk_count,
    ai_summary: summaryIsReady ? d.ai_summary ?? null : null,
    ai_summary_status: summaryIsCurrent ? d.ai_summary_status ?? "PENDING" : "PENDING",
    ai_summary_model: summaryIsReady ? d.ai_summary_model ?? null : null,
    ai_summary_content_revision: summaryIsReady ? d.ai_summary_content_revision ?? null : null,
    ai_summary_updated_at:
      summaryIsReady && d.ai_summary_updated_at
        ? d.ai_summary_updated_at.toISOString()
        : null,
    created_by: d.created_by,
    created_at: d.created_at.toISOString(),
    updated_at: d.updated_at.toISOString(),
  };
}
