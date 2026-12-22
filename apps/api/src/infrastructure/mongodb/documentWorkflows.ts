import { Db, MongoServerError, ObjectId } from "mongodb";
import type { UserRecord } from "../../domain/auth/types";
import { DocumentAccessService } from "../../domain/access/DocumentAccessService";
import { NotFoundError } from "../../common/errors/AppError";
import { ConflictError, ForbiddenError } from "../../common/errors/httpErrors";

import type { StorageService } from "../storage/StorageService";
import { MongoDocumentAudioRepository } from "./documentAudioRepository";
import { MongoDocumentRepository } from "./documentRepository";

const oid = (id: string) => new ObjectId(id);
const trashFilter = { in_trash: true, deleted_at: { $type: "date" as const }, cleanup_pending: { $ne: true } };
const missing = () => new NotFoundError("Không tìm thấy tài liệu");
export class MongoDocumentWorkflows {
  constructor(private readonly db: Db, private readonly storage?: Pick<StorageService,"delete">) {}
  async ensureIndexes() {
    await this.db.collection("document_follows").createIndex({ user_id: 1, document_id: 1 }, { unique: true });
    await this.db.collection("documents").createIndex({ in_trash: 1, deleted_at: -1 }, { partialFilterExpression: { in_trash: true } });
  }
  async trashList(page: number) {
    const rows = await this.db.collection("documents").find(trashFilter, { projection: { title: 1, deleted_at: 1, purge_started: 1 } })
      .sort({ deleted_at: -1, _id: 1 }).skip((page - 1) * 20).limit(21).toArray();
    return { more: rows.length > 20, items: rows.slice(0, 20).map(r => ({ id: r._id.toHexString(), title: r.title as string, purge_started: r.purge_started === true, deleted_at: (r.deleted_at as Date).toISOString() })) };
  }
  async move(id: string, actor: UserRecord, restore: boolean) {
    const _id = oid(id), now = new Date(), docs = this.db.collection("documents");
    const revoke = () => this.db.collection("document_public_shares").updateMany({ document_id: _id, active: true },
      { $set: { active: false, revoked_by: oid(actor.id), revoked_at: now } });
    if (!restore) {
      const result = await docs.updateOne({ _id, deleted_at: { $exists: false }, status: { $in: ["READY", "FAILED"] } },
        { $set: { in_trash: true, deleted_at: now, deleted_by: oid(actor.id), updated_at: now }, $unset: { _active: "" } });
      if (!result.matchedCount) {
        if (await docs.findOne({ _id, deleted_at: { $exists: false } }, { projection: { _id: 1 } }))
          throw new ConflictError("Chỉ có thể chuyển tài liệu đã xử lý xong hoặc thất bại vào thùng rác.");
        throw missing();
      }
      await revoke();
      return;
    }
    const previous = await docs.findOne({ _id, ...trashFilter, purge_started: { $ne: true } }, { projection: { deleted_at: 1 } });
    if (!previous) throw missing();
    await revoke();
    try {
      const result = await docs.updateOne({ _id, ...trashFilter, purge_started: { $ne: true }, deleted_at: previous.deleted_at },
        { $set: { _active: true, updated_at: now }, $unset: { in_trash: "", deleted_at: "", deleted_by: "" } });
      if (!result.matchedCount) throw missing();
    } catch (e) {
      if (e instanceof MongoServerError && e.code === 11000) throw new ConflictError("Đã có tài liệu trùng mã hoặc tệp. Hãy kiểm tra trước khi khôi phục.");
      throw e;
    }
  }
  async purge(id: string, actor: UserRecord, deletedAt: Date) {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    const storage = this.storage;
    if (!storage) throw new Error("Storage unavailable");
    const docs = this.db.collection("documents"), _id = oid(id);
    const audioStore = new MongoDocumentAudioRepository(this.db);
    const audio = await audioStore.find(id);
    if (audio && ["PENDING", "PROCESSING"].includes(audio.status) && audio.lease_expires_at > new Date())
      throw new ConflictError("Đang xử lý âm thanh.");
    // A matching deletion timestamp prevents a stale dialog from deleting a restored and re-trashed file.
    const now = new Date(), lease = new Date(now.getTime() + 300_000);
    const record = await docs.findOneAndUpdate({
      ...trashFilter, _id, deleted_at: deletedAt, status: { $in: ["READY","FAILED"] },
      $or: [{ purge_until: { $exists: false } }, { purge_until: { $lte: now } }]
    }, { $set: { purge_started: true, purge_until: lease } }, { returnDocument: "after" });
    if (!record) {
      if (await docs.findOne({ _id, ...trashFilter })) throw new ConflictError("Tài liệu đã thay đổi hoặc đang xử lý.");
      throw missing();
    }
    const claim = { _id, in_trash: true, purge_until: lease, deleted_at: deletedAt };
    try {
      const keys = new Set<string>([record.storage_key, ...(record.file_versions ?? []).map((v: { storage_key: string }) => v.storage_key)]);
      if (audio) {
        for (const version of [audio, ...audio.retained_versions ?? []])
          for (const section of version.sections) keys.add(section.storage_key);
        for (const key of audio.cleanup_keys ?? []) keys.add(key);
      }
      for (const key of keys) await storage.delete(key);
      // Keep the inventory until cleanup succeeds. Failed purges can be retried but never restored.
      await new MongoDocumentRepository(this.db).cleanupDependents(id);
      await this.db.collection("document_follows").deleteMany({ document_id: _id });
      await this.db.collection("document_audio").deleteOne({ document_id: _id });
      if (!(await docs.deleteOne(claim)).deletedCount) throw new ConflictError("Thao tác đã thay đổi.");
    } catch (error) {
      await docs.updateOne(claim, { $unset: { purge_until: "" } });
      throw error;
    }
  }
  async follow(id: string, actor: UserRecord, value?: boolean) {
    const key = { user_id: oid(actor.id), document_id: oid(id) };
    const follows = this.db.collection("document_follows");
    const filter = new DocumentAccessService().buildReadableDocumentFilter(actor, "CONSUME", oid);
    const doc = await this.db.collection("documents").findOne({ ...filter, _id: key.document_id, status: "READY" }, { projection: { updated_at: 1 } });
    if (!doc) throw missing();
    if (value === undefined) return Boolean(await follows.findOne(key));
    if (!value) await follows.deleteOne(key);
    else {
      try { await follows.updateOne(key, { $setOnInsert: { baseline: doc.updated_at ?? new Date() } }, { upsert: true }); }
      catch (e) { if (!(e instanceof MongoServerError && e.code === 11000)) throw e; }
    }
    return value;
  }
  async feedback(page: number, reason?: string, reviewed?: boolean) {
    const filter = { ...(reason ? { reason } : {}), ...(reviewed === undefined ? {} : { reviewed }) };
    const [result] = await this.db.collection("feedback").aggregate<{
      groups: { _id: string; count: number }[];
      rows: { _id: ObjectId; reason: string; reviewed: boolean; updated_at: Date }[]
    }>([
      { $match: { rating: "NOT_HELPFUL", expires_at: { $gt: new Date() } } },
      { $project: { reason: 1, updated_at: 1, reviewed: { $ne: [{ $ifNull: ["$reviewed_at", null] }, null] } } },
      { $facet: { groups: [{ $group: { _id: "$reason", count: { $sum: 1 } } }],
        rows: [{ $match: filter }, { $sort: { updated_at: -1, _id: 1 } }, { $skip: (page - 1) * 20 }, { $limit: 21 }] } }
    ]).toArray();
    return { counts: Object.fromEntries((result?.groups ?? []).map(g => [g._id, g.count])),
      more: (result?.rows.length ?? 0) > 20, items: (result?.rows ?? []).slice(0, 20).map(r => ({
        id: r._id.toHexString(), reason: r.reason, reviewed: r.reviewed, updated_at: r.updated_at.toISOString()
      })) };
  }
  async review(id: string, actor: UserRecord, updated: string, reviewed: boolean) {
    const key = { _id: oid(id), rating: "NOT_HELPFUL", expires_at: { $gt: new Date() } };
    const feedback = this.db.collection("feedback");
    const change = await feedback.updateOne({ ...key, updated_at: new Date(updated) }, reviewed ?
      { $set: { reviewed_at: new Date(), reviewed_by: oid(actor.id) } } : { $unset: { reviewed_at: "", reviewed_by: "" } });
    if (!change.matchedCount) {
      if (await feedback.findOne(key, { projection: { _id: 1 } })) throw new ConflictError("Phản hồi đã thay đổi. Hãy tải lại.");
      throw new NotFoundError("Không tìm thấy phản hồi");
    }
  }
}
export type DocumentWorkflows = Pick<MongoDocumentWorkflows, "purge" | "trashList" | "move" | "follow" | "feedback" | "review">;
