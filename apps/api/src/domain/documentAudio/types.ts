import type { DocumentAudioDto, DocumentAudioSectionDto } from "@document-rag/contracts";

export interface DocumentAudioSection extends DocumentAudioSectionDto { storage_key: string }
export interface DocumentAudioVersion {
  document_id: string;
  id: string;
  status: DocumentAudioDto["status"];
  is_partial?: boolean;
  file_revision?: number;
  content_revision: number;
  source_hash: string;
  voice_id: string;
  voice_name: string;
  model: string;
  sections: DocumentAudioSection[];
  duration_seconds: number;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  error: string | null;
}
export interface DocumentAudioRecord extends DocumentAudioVersion {
  total_sections?: number;
  cleanup_keys: string[];
  lease_expires_at: Date;
  retained_versions?: DocumentAudioVersion[];
  deleting_version_id?: string;
}

export interface DocumentAudioRepository {
  ensureIndexes(): Promise<void>;
  find(documentId: string): Promise<DocumentAudioRecord | null>;
  /** Compare-and-swap, including absent records; unique document index prevents duplicates. */
  claim(record: DocumentAudioRecord, previousId: string | null, now: Date): Promise<boolean>;
  save(record: DocumentAudioRecord, now: Date, expectedId?: string): Promise<boolean>;
  renewLease?(documentId: string, generationId: string, now: Date, expiresAt: Date): Promise<boolean>;
  remove(documentId: string, generationId: string, now: Date): Promise<boolean>;
}
