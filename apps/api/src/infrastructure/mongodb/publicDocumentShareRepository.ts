import { Db, MongoServerError, ObjectId } from "mongodb";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository, PublicShareApproval } from "../../domain/publicShares/types";

interface ShareDoc {
  publication?: PublicShareApproval;
  _id: ObjectId;
  document_id: ObjectId;
  token_hash: string;
  short_code?: string;
  active: boolean;
  allow_download?: boolean;
  allow_original_view?: boolean;
  allow_audio?: boolean;
  allow_audio_download?: boolean;
  expires_at?: Date;
  created_by: ObjectId;
  created_at: Date;
  revoked_by?: ObjectId;
  revoked_at?: Date;
}

const oid = (value: string) => ObjectId.isValid(value) ? new ObjectId(value) : null;
const from = (share: ShareDoc): PublicDocumentShareRecord => ({
  publication: share.publication,
  id: share._id.toHexString(),
  document_id: share.document_id.toHexString(),
  token_hash: share.token_hash,
  short_code: share.short_code,
  active: share.active,
  allow_download: share.allow_download ?? false,
  allow_original_view: share.allow_original_view ?? share.allow_download ?? false,
  allow_audio: share.allow_audio ?? false,
  allow_audio_download: share.allow_audio_download ?? false,
  expires_at: share.expires_at,
  created_by: share.created_by.toHexString(),
  created_at: share.created_at,
  revoked_by: share.revoked_by?.toHexString(),
  revoked_at: share.revoked_at,
});

export class MongoPublicDocumentShareRepository implements PublicDocumentShareRepository {
  private readonly shares;
  constructor(db: Db) { this.shares = db.collection<ShareDoc>("document_public_shares"); }
  async ensureIndexes() {
    await this.shares.createIndexes([
      { key: { token_hash: 1 }, unique: true, name: "document_public_shares_token_unique" },
      { key: { short_code: 1 }, unique: true, sparse: true, name: "document_public_shares_short_code_unique" },
      { key: { document_id: 1 }, unique: true, partialFilterExpression: { active: true }, name: "document_public_shares_active_document_unique" },
      { key: { created_by: 1, created_at: -1 }, name: "document_public_shares_creator_timeline" },
    ]);
  }
  async findActiveByDocumentId(documentId: string) { const id = oid(documentId); if (!id) return null; const share = await this.shares.findOne({ document_id: id, active: true }); return share ? from(share) : null; }
  async findActiveByDocumentIds(documentIds: string[]) {
    const ids = documentIds.map(oid).filter((id): id is ObjectId => id !== null);
    if (!ids.length) return [];
    return (await this.shares.find({ document_id: { $in: ids }, active: true }).toArray()).map(from);
  }
  async findActiveByTokenHash(tokenHash: string) { const share = await this.shares.findOne({ token_hash: tokenHash, active: true }); return share ? from(share) : null; }
  async findByCodeOrTokenHash(code: string, tokenHash: string) { const share = await this.shares.findOne({ $or: [{ short_code: code }, { token_hash: tokenHash }] }); return share ? from(share) : null; }
  async listRecent(limit: number, createdBy?: string) {
    const creatorId = createdBy ? oid(createdBy) : null;
    if (createdBy && !creatorId) return [];
    const query = creatorId ? { created_by: creatorId } : {};
    return (await this.shares.find(query).sort({ created_at: -1, _id: -1 }).limit(limit).toArray()).map(from);
  }
  async createActive(documentId: string, tokenHash: string, shortCode: string, actorId: string, createdAt: Date, allowDownload: boolean, expiresAt?: Date, allowAudio = false, allowAudioDownload = false, allowOriginalView = allowDownload, publication?: PublicShareApproval) {
    const document_id = oid(documentId); const created_by = oid(actorId); if (!document_id || !created_by) return null;
    const share: ShareDoc = { _id: new ObjectId(), document_id, token_hash: tokenHash, short_code: shortCode, active: true, allow_download: allowDownload, allow_original_view: allowOriginalView, allow_audio: allowAudio, allow_audio_download: allowAudioDownload, expires_at: expiresAt, created_by, created_at: createdAt, ...(publication ? { publication } : {}) };
    try { await this.shares.insertOne(share); return from(share); }
    catch (error) { if (error instanceof MongoServerError && error.code === 11000) return null; throw error; }
  }
  async updateActive(documentId: string, allowDownload: boolean, expiresAt?: Date, allowAudio = false, allowAudioDownload = false, allowOriginalView = allowDownload, publication?: PublicShareApproval, expectedShareId?: string) {
    const document_id = oid(documentId); if (!document_id) return null;
    const grants = { allow_download: allowDownload, allow_original_view: allowOriginalView, allow_audio: allowAudio, allow_audio_download: allowAudioDownload, ...(publication ? { publication } : {}) };
    const update = expiresAt ? { $set: { ...grants, expires_at: expiresAt } } : { $set: grants, $unset: { expires_at: "" as const } };
    const share = await this.shares.findOneAndUpdate({
      document_id, active: true, ...(expectedShareId ? { _id: new ObjectId(expectedShareId) } : {}),
      $or: [{ expires_at: { $exists: false } }, { expires_at: { $type: "null" } }, { expires_at: { $gt: new Date() } }],
    }, update, { returnDocument: "after" });
    return share ? from(share) : null;
  }
  async revokeActive(documentId: string, actorId: string, revokedAt: Date, expectedShareId?: string) { const document_id = oid(documentId); const revoked_by = oid(actorId); if (!document_id || !revoked_by) return false; const result = await this.shares.updateOne({ document_id, active: true, ...(expectedShareId ? { _id: new ObjectId(expectedShareId) } : {}) }, { $set: { active: false, revoked_by, revoked_at: revokedAt } }); return result.modifiedCount === 1; }
}
