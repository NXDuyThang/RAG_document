import { type Db, type Document, ObjectId, MongoServerError } from "mongodb";
import type { NotificationDto } from "@document-rag/contracts";
import type { UserRecord } from "../../domain/auth/types";
import type { NotificationRepository } from "../../domain/notifications/types";
import { DocumentAccessService } from "../../domain/access/DocumentAccessService";
import { NotFoundError } from "../../common/errors/AppError";

// Tracking metadata is available to its owner before READY, but never bypasses
// the final ACL chosen by Admin. Content/download still require normal access.
export function notificationDocumentFilter(actor: UserRecord): Document {
  const tracking = new DocumentAccessService().buildReadableDocumentFilter(actor, "CONSUME", id => new ObjectId(id));
  delete tracking.status;
  return { deleted_at: { $exists: false }, ...(actor.role === "ADMIN"
    ? { $or: [{ created_by: new ObjectId(actor.id) }, { submitted_at: { $exists: true }, status: "PENDING_REVIEW" }] }
    : { created_by: new ObjectId(actor.id), $or: [{ submitted_at: { $exists: true }, review_decision: { $ne: "APPROVED" } }, tracking] }) };
}

export function notificationPipeline(actor: UserRecord): Document[] {
  const terminal = { $in: ["$status", ["READY", "FAILED"]] };
  const readable = new DocumentAccessService().buildReadableDocumentFilter(actor, "CONSUME", id => new ObjectId(id));
  return [
    { $match: notificationDocumentFilter(actor) },
    { $set: { notification_kind: { $switch: { branches: [
      { case: { $eq: ["$status", "PENDING_REVIEW"] }, then: actor.role === "ADMIN" ? "REVIEW_REQUESTED" : "SUBMITTED" },
      { case: terminal, then: "$status" },
      { case: { $in: ["$review_decision", ["APPROVED", "REJECTED", "WITHDRAWN"]] }, then: "$review_decision" },
    ], default: "UPLOADED" } } } },
    { $project: { _id: 0, document_id: { $toString: "$_id" }, document_title: "$title", kind: "$notification_kind",
      id: { $concat: [{ $toString: "$_id" }, ":", "$notification_kind", ":", { $toString: { $ifNull: ["$file_revision", 0] } }, ":", { $toString: { $cond: [terminal, { $ifNull: ["$processing_attempts", 0] }, 0] } }] },
      created_at: { $cond: [terminal, { $ifNull: ["$processing_completed_at", { $ifNull: ["$file_updated_at", "$created_at"] }] }, { $ifNull: ["$reviewed_at", { $ifNull: ["$submitted_at", "$created_at"] }] }] },
      reason: { $cond: [{ $eq: ["$review_decision", "REJECTED"] }, { $ifNull: ["$review_reason", ""] }, ""] },
    } },
    { $unionWith: { coll: "document_follows", pipeline: [
      { $match: { user_id: new ObjectId(actor.id) } },
      { $lookup: { from: "documents", let: { id: "$document_id", baseline: "$baseline" }, pipeline: [
        { $match: { ...readable, status: "READY", $expr: { $and: [
          { $eq: ["$_id", "$$id"] }, { $gt: ["$updated_at", "$$baseline"] }
        ] } } }, { $project: { title: 1, updated_at: 1 } }
      ], as: "current" } },
      { $unwind: "$current" },
      { $project: { _id: 0, document_id: { $toString: "$document_id" }, document_title: "$current.title",
        kind: { $literal: "UPDATED" }, created_at: "$current.updated_at", reason: { $literal: "" },
        id: { $concat: [{ $toString: "$document_id" }, ":UPDATED:0:", { $toString: { $toLong: "$current.updated_at" } }] }
      } }
    ]
    } },
  ];
}

const titles: Record<NotificationDto["kind"], string> = {
  UPDATED: "Tài liệu đang theo dõi đã được cập nhật",
  SUBMITTED: "Đã gửi tài liệu, đang chờ duyệt", UPLOADED: "Đã tải tài liệu, đang chờ xử lý",
  REVIEW_REQUESTED: "Có tài liệu chờ bạn duyệt", APPROVED: "Tài liệu đã được duyệt, đang xử lý",
  REJECTED: "Tài liệu bị từ chối", WITHDRAWN: "Đã hủy gửi tài liệu", READY: "Tài liệu đã xử lý xong", FAILED: "Xử lý tài liệu thất bại",
};
interface EventRow { id: string; document_id: string; document_title: string; kind: NotificationDto["kind"]; created_at: Date; reason: string; read: boolean }
interface Receipt { user_id: ObjectId; notification_id: string; read_at: Date }
export class MongoNotificationRepository implements NotificationRepository {
  constructor(private readonly db: Db) {}
  async ensureIndexes() {
    await this.db.collection<Receipt>("notification_reads").createIndex({ user_id: 1, notification_id: 1 }, { unique: true, name: "notification_reads_user_event" });
  }
  async list(actor: UserRecord, page: number, limit: number) {
    const result = await this.db.collection("documents").aggregate<{ data: EventRow[]; total: { count: number }[]; unread: { count: number }[] }>([
      ...notificationPipeline(actor),
      { $lookup: { from: "notification_reads", let: { event_id: "$id" }, pipeline: [{ $match: { user_id: new ObjectId(actor.id), $expr: { $eq: ["$notification_id", "$$event_id"] } } }, { $limit: 1 }, { $project: { _id: 1 } }], as: "receipts" } },
      { $set: { read: { $gt: [{ $size: "$receipts" }, 0] } } },
      { $unset: "receipts" },
      { $facet: { data: [{ $sort: { created_at: -1, id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "count" }], unread: [{ $match: { read: false } }, { $count: "count" }] } },
    ]).next();
    return { data: (result?.data ?? []).map(row => ({ id: row.id, kind: row.kind, document_id: row.document_id, document_title: row.document_title, title: titles[row.kind], message: row.reason, created_at: row.created_at.toISOString(), read: row.read,
      href: actor.role === "ADMIN" ? row.kind === "REVIEW_REQUESTED" ? "/admin/documents/submissions" : `/admin/documents/${row.document_id}` : row.kind === "UPDATED" ? `/documents/${row.document_id}` : "/documents/submissions" })), total: result?.total[0]?.count ?? 0, unread: result?.unread[0]?.count ?? 0 };
  }
  async markRead(actor: UserRecord, ids: string[]) {
    const visible = await this.db.collection("documents").aggregate<{ id: string }>([...notificationPipeline(actor), { $match: { id: { $in: ids } } }, { $project: { id: 1 } }]).toArray();
    if (visible.length !== ids.length) throw new NotFoundError("Không tìm thấy thông báo");
    const receipts = this.db.collection<Receipt>("notification_reads");
    await Promise.all(ids.map(async notification_id => {
      try { await receipts.updateOne({ user_id: new ObjectId(actor.id), notification_id }, { $setOnInsert: { read_at: new Date() } }, { upsert: true }); }
      catch (error) { if (!(error instanceof MongoServerError && error.code === 11000)) throw error; }
    }));
  }
}
