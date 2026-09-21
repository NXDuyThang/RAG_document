export interface PublicDocumentShareRecord {
  id: string;
  document_id: string;
  token_hash: string;
  active: boolean;
  created_by: string;
  created_at: Date;
  revoked_by?: string;
  revoked_at?: Date;
}

export interface PublicDocumentShareRepository {
  ensureIndexes(): Promise<void>;
  findActiveByDocumentId(documentId: string): Promise<PublicDocumentShareRecord | null>;
  findActiveByTokenHash(tokenHash: string): Promise<PublicDocumentShareRecord | null>;
  createActive(documentId: string, tokenHash: string, actorId: string, createdAt: Date): Promise<PublicDocumentShareRecord | null>;
  revokeActive(documentId: string, actorId: string, revokedAt: Date): Promise<boolean>;
}
