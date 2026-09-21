import { Db, MongoServerError, ObjectId } from "mongodb";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository } from "../../domain/publicShares/types";

interface ShareDoc {
  _id: ObjectId;
  document_id: ObjectId;
  token_hash: string;
  active: boolean;
  created_by: ObjectId;
  created_at: Date;
  revoked_by?: ObjectId;
  revoked_at?: Date;
}

const oid = (value: string) => ObjectId.isValid(value) ? new ObjectId(value) : null;
const from = (share: ShareDoc): PublicDocumentShareRecord => ({
  id: share._id.toHexString(),
  document_id: share.document_id.toHexString(),
  token_hash: share.token_hash,
  active: share.active,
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
      { key: { document_id: 1 }, unique: true, partialFilterExpression: { active: true }, name: "document_public_shares_active_document_unique" },
    ]);
  }
  async findActiveByDocumentId(documentId: string) { const id = oid(documentId); if (!id) return null; const share = await this.shares.findOne({ document_id: id, active: true }); return share ? from(share) : null; }
  async findActiveByTokenHash(tokenHash: string) { const share = await this.shares.findOne({ token_hash: tokenHash, active: true }); return share ? from(share) : null; }
  async createActive(documentId: string, tokenHash: string, actorId: string, createdAt: Date) {
    const document_id = oid(documentId); const created_by = oid(actorId); if (!document_id || !created_by) return null;
    const share: ShareDoc = { _id: new ObjectId(), document_id, token_hash: tokenHash, active: true, created_by, created_at: createdAt };
    try { await this.shares.insertOne(share); return from(share); }
    catch (error) { if (error instanceof MongoServerError && error.code === 11000) return null; throw error; }
  }
  async revokeActive(documentId: string, actorId: string, revokedAt: Date) { const document_id = oid(documentId); const revoked_by = oid(actorId); if (!document_id || !revoked_by) return false; const result = await this.shares.updateOne({ document_id, active: true }, { $set: { active: false, revoked_by, revoked_at: revokedAt } }); return result.modifiedCount === 1; }
}
