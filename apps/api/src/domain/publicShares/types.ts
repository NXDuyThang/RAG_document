export interface PublicShareApproval {
  policy_version: 1; approved_by: string; approved_at: Date;
  approver_token_version: number; document_fingerprint: string;
}
export interface PublicDocumentShareRecord {
  publication?: PublicShareApproval;
  id: string;
  document_id: string;
  token_hash: string;
  short_code?: string;
  active: boolean;
  allow_download: boolean;
  allow_original_view?: boolean;
  allow_audio?: boolean;
  allow_audio_download?: boolean;
  expires_at?: Date;
  created_by: string;
  created_at: Date;
  revoked_by?: string;
  revoked_at?: Date;
}

export interface PublicDocumentShareRepository {
  ensureIndexes(): Promise<void>;
  findActiveByDocumentId(documentId: string): Promise<PublicDocumentShareRecord | null>;
  findActiveByDocumentIds(documentIds: string[]): Promise<PublicDocumentShareRecord[]>;
  findActiveByTokenHash(tokenHash: string): Promise<PublicDocumentShareRecord | null>;
  findByCodeOrTokenHash(code: string, tokenHash: string): Promise<PublicDocumentShareRecord | null>;
  listRecent(limit: number, createdBy?: string): Promise<PublicDocumentShareRecord[]>;
  createActive(documentId: string, tokenHash: string, shortCode: string, actorId: string, createdAt: Date, allowDownload: boolean, expiresAt?: Date, allowAudio?: boolean, allowAudioDownload?: boolean, allowOriginalView?: boolean, publication?: PublicShareApproval): Promise<PublicDocumentShareRecord | null>;
  updateActive(documentId: string, allowDownload: boolean, expiresAt?: Date, allowAudio?: boolean, allowAudioDownload?: boolean, allowOriginalView?: boolean, publication?: PublicShareApproval, expectedShareId?: string): Promise<PublicDocumentShareRecord | null>;
  revokeActive(documentId: string, actorId: string, revokedAt: Date, expectedShareId?: string): Promise<boolean>;
}
