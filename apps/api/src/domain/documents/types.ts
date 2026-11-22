import type { AccessLevel, DocumentStatus, FileType, ProcessingProgressDto } from "@document-rag/contracts";

export interface DocumentRecord {
  id: string; document_code?: string; title: string; description?: string;
  original_file_name: string; storage_key: string; file_type: FileType; mime_type: string;
  file_size: number; checksum_sha256: string; category_id: string; department_id: string;
  access_level: AccessLevel; allowed_department_ids: string[]; allowed_user_ids: string[];
  version?: string; status: DocumentStatus; processing_attempts: number;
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
  created_at: Date; updated_at: Date; deleted_at?: Date; deleted_by?: string; cleanup_pending?: boolean;
  cleanup_error?: { code: string; message: string };
}
export type DocumentSortField = "created_at" | "title";
export type SortOrder = "asc" | "desc";
export interface DocumentListFilter { page: number; limit: number; query?: string; department_id?: string; category_id?: string; status?: DocumentStatus; file_type?: FileType; file_types?: FileType[]; access_level?: AccessLevel; created_from?: Date; created_to?: Date; sort_by?: DocumentSortField; sort_order?: SortOrder }
export interface DocumentRepository {
  ensureIndexes(): Promise<void>; list(filter: DocumentListFilter, accessFilter: Record<string, unknown>): Promise<{ documents: DocumentRecord[]; total: number }>;
  findById(id: string): Promise<DocumentRecord | null>; findByCode(code: string): Promise<DocumentRecord | null>; create(record: Omit<DocumentRecord, "id">): Promise<DocumentRecord>;
  update(id: string, values: Partial<DocumentRecord>): Promise<DocumentRecord | null>; softDelete(id: string, actor: string): Promise<DocumentRecord | null>;
  retryFailed(id: string): Promise<DocumentRecord | null>; completeCleanup(id: string): Promise<void>;
  failCleanup(id: string, error: { code: string; message: string }): Promise<void>; cleanupResources(id: string): Promise<void>;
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
export function toDocumentDto(d: DocumentRecord, includeAdminFields = false) {
  const summaryIsCurrent = d.status === "READY";
  const summaryIsReady = summaryIsCurrent && d.ai_summary_status === "READY";

  return {
    id: d.id,
    document_code: d.document_code ?? null,
    title: d.title,
    description: d.description ?? null,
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
    version: d.version ?? null,
    status: d.status,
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
