import type { DocumentFileReplacement, DocumentFileVersion, DocumentRecord } from "./types";
import { INITIAL_DOCUMENT_VERSION } from "@document-rag/contracts";

export function currentFileVersion(document: DocumentRecord): DocumentFileVersion {
  return { revision: document.file_revision ?? 0, version: document.version ?? ((document.file_revision ?? 0) === 0 ? INITIAL_DOCUMENT_VERSION : undefined), original_file_name: document.original_file_name,
    storage_key: document.storage_key, file_type: document.file_type, mime_type: document.mime_type,
    file_size: document.file_size, checksum_sha256: document.checksum_sha256,
    uploaded_at: document.file_updated_at ?? document.created_at, uploaded_by: document.file_uploaded_by ?? document.created_by };
}
export function fileVersionChanges(previous: DocumentRecord, replacement: DocumentFileReplacement) {
  const { uploaded_at, uploaded_by, ...file } = replacement;
  const archive: DocumentFileVersion = { ...currentFileVersion(previous), replaced_at: uploaded_at };
  if (previous.status === "READY") {
    const { department_id, access_level, allowed_department_ids, allowed_user_ids } = previous;
    archive.archived_access = { department_id, access_level, allowed_department_ids, allowed_user_ids };
  }
  const values: Partial<DocumentRecord> = { ...file, file_revision: archive.revision + 1, file_updated_at: uploaded_at, file_uploaded_by: uploaded_by,
    status: "PENDING", processing_source: "ORIGINAL", processing_recoveries: 0, content_revision: 0, chunk_count: 0,
    ai_summary_status: "PENDING", ai_summary_attempts: 0, updated_at: uploaded_at };
  const unset = Object.fromEntries([
    "processing_lease_id", "processing_lease_expires_at", "processing_started_at", "processing_completed_at", "processing_error",
    "processing_progress", "processing_resume", "processing_checkpoint_attempt", "processing_fingerprint", "indexed_content_revision", "embedding_model",
    "ai_summary", "ai_summary_model", "ai_summary_content_revision", "ai_summary_updated_at", "ai_summary_error", "ai_summary_lease_id", "ai_summary_lease_expires_at",
  ].map((key) => [key, "" as const]));
  return { archive, values, unset };
}
export function toFileVersionDto(version: DocumentFileVersion, current: boolean) {
  return { revision: version.revision, version: version.version ?? (version.revision === 0 ? INITIAL_DOCUMENT_VERSION : null), original_file_name: version.original_file_name,
    file_type: version.file_type, file_size: version.file_size, uploaded_at: version.uploaded_at.toISOString(),
    replaced_at: version.replaced_at?.toISOString() ?? null, is_current: current };
}
