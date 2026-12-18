import { Collection, Db, MongoServerError, ObjectId, type UpdateFilter } from "mongodb";
import type { AdminMetrics, FeedbackInput, FeedbackRecord, FeedbackRepository, MetricsRepository, MetricsPeriodDays } from "../../domain/history/types";

interface FeedbackDb {
  _id: ObjectId;
  chat_id: ObjectId;
  user_id: ObjectId;
  rating: "HELPFUL" | "NOT_HELPFUL";
  reason?: "WRONG_SOURCE" | "MISSING_INFORMATION" | "IRRELEVANT" | "OTHER";
  comment?: string;
  reviewed_at?: Date;
  reviewed_by?: ObjectId;
  created_at: Date;
  updated_at: Date;
  expires_at: Date;
}

export class MongoFeedbackRepository implements FeedbackRepository {
  private readonly feedback: Collection<FeedbackDb>;
  constructor(db: Db) { this.feedback = db.collection<FeedbackDb>("feedback"); }

  async ensureIndexes(): Promise<void> {
    await this.feedback.createIndexes([
      { key: { chat_id: 1, user_id: 1 }, unique: true, name: "feedback_chat_user_unique" },
      { key: { expires_at: 1 }, expireAfterSeconds: 0, name: "feedback_retention_ttl" },
    ]);
  }

  async upsert(input: FeedbackInput, userId: string, expiresAt: Date): Promise<FeedbackRecord> {
    const filter = { chat_id: new ObjectId(input.chat_id), user_id: new ObjectId(userId) };
    const now = new Date();
    const unset: { reason?: true; comment?: true } = {};
    if (!input.reason) unset.reason = true;
    if (!input.comment) unset.comment = true;
    const update: UpdateFilter<FeedbackDb> = {
      $set: { rating: input.rating, updated_at: now, expires_at: expiresAt, ...(input.reason ? { reason: input.reason } : {}), ...(input.comment ? { comment: input.comment } : {}) },
      $setOnInsert: { created_at: now },
      $unset: { ...unset, reviewed_at: "", reviewed_by: "" },
    };
    let record: FeedbackDb | null;
    try { record = await this.feedback.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" }); }
    catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
      record = await this.feedback.findOneAndUpdate(filter, update, { returnDocument: "after" });
    }
    if (!record) throw new Error("Feedback upsert failed");
    return fromFeedbackDb(record);
  }
}

export class MongoMetricsRepository implements MetricsRepository {
  constructor(private readonly db: Db) {}

  async getMetrics(periodDays: MetricsPeriodDays = 30): Promise<AdminMetrics> {
    const now = new Date();
    const since = new Date(now.getTime() - periodDays * 86_400_000);
    const [documentGroups, totalUsers, totalQueries, feedbackGroups, readershipRows] = await Promise.all([
      this.db.collection("documents").aggregate<{ _id: "PENDING" | "PROCESSING" | "READY" | "FAILED"; count: number }>([{ $match: { deleted_at: { $exists: false } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
      this.db.collection("users").countDocuments({}),
      this.db.collection("chats").countDocuments({}),
      this.db.collection("feedback").aggregate<{ _id: "HELPFUL" | "NOT_HELPFUL"; count: number }>([{ $group: { _id: "$rating", count: { $sum: 1 } } }]).toArray(),
      this.db.collection("recently_opened_documents").aggregate<{
        summary: { unique_readers: number; documents_viewed: number }[];
        popular_documents: { _id: ObjectId; title: string; document_code: string | null; file_type: string; viewer_count: number; last_opened_at: Date }[];
      }>([
        { $match: { opened_at: { $gte: since, $lte: now } } },
        { $lookup: { from: "documents", localField: "document_id", foreignField: "_id", pipeline: [
          { $match: { deleted_at: { $exists: false }, status: "READY" } },
          { $project: { title: 1, document_code: 1, file_type: 1 } },
        ], as: "document" } },
        { $unwind: "$document" },
        { $facet: {
          summary: [
            { $group: { _id: null, readers: { $addToSet: "$user_id" }, documents: { $addToSet: "$document_id" } } },
            { $project: { _id: 0, unique_readers: { $size: "$readers" }, documents_viewed: { $size: "$documents" } } },
          ],
          popular_documents: [
            { $group: { _id: "$document_id", title: { $first: "$document.title" }, document_code: { $first: "$document.document_code" }, file_type: { $first: "$document.file_type" }, readers: { $addToSet: "$user_id" }, last_opened_at: { $max: "$opened_at" } } },
            { $project: { title: 1, document_code: 1, file_type: 1, last_opened_at: 1, viewer_count: { $size: "$readers" } } },
            { $sort: { viewer_count: -1, last_opened_at: -1, _id: 1 } },
            { $limit: 10 },
          ],
        } },
      ]).toArray(),
    ]);
    const documentsByStatus: AdminMetrics["documents_by_status"] = { PENDING: 0, PROCESSING: 0, READY: 0, FAILED: 0 };
    for (const group of documentGroups) if (group._id in documentsByStatus) documentsByStatus[group._id] = group.count;
    const feedback = { helpful: 0, not_helpful: 0 };
    for (const group of feedbackGroups) {
      if (group._id === "HELPFUL") feedback.helpful = group.count;
      else feedback.not_helpful = group.count;
    }
    const readership = readershipRows[0];
    return { documents_by_status: documentsByStatus, total_users: totalUsers, total_queries: totalQueries, feedback,
      document_readership: {
        period_days: periodDays,
        unique_readers: readership?.summary[0]?.unique_readers ?? 0,
        documents_viewed: readership?.summary[0]?.documents_viewed ?? 0,
        popular_documents: (readership?.popular_documents ?? []).map((document) => ({
          document_id: document._id.toHexString(), title: document.title, document_code: document.document_code ?? null,
          file_type: document.file_type, viewer_count: document.viewer_count, last_opened_at: document.last_opened_at.toISOString(),
        })),
      },
    };
  }
}

function fromFeedbackDb(record: FeedbackDb): FeedbackRecord {
  return { id: record._id.toHexString(), chat_id: record.chat_id.toHexString(), user_id: record.user_id.toHexString(), rating: record.rating, reason: record.reason, comment: record.comment, created_at: record.created_at, updated_at: record.updated_at };
}
