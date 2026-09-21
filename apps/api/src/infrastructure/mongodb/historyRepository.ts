import { Collection, Db, MongoServerError, ObjectId, type UpdateFilter } from "mongodb";
import type { AdminMetrics, FeedbackInput, FeedbackRecord, FeedbackRepository, MetricsRepository } from "../../domain/history/types";

interface FeedbackDb {
  _id: ObjectId;
  chat_id: ObjectId;
  user_id: ObjectId;
  rating: "HELPFUL" | "NOT_HELPFUL";
  reason?: "WRONG_SOURCE" | "MISSING_INFORMATION" | "IRRELEVANT" | "OTHER";
  comment?: string;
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
      $unset: unset,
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

  async getMetrics(): Promise<AdminMetrics> {
    const [documentGroups, totalUsers, totalQueries, feedbackGroups] = await Promise.all([
      this.db.collection("documents").aggregate<{ _id: "PENDING" | "PROCESSING" | "READY" | "FAILED"; count: number }>([{ $match: { deleted_at: { $exists: false } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
      this.db.collection("users").countDocuments({}),
      this.db.collection("chats").countDocuments({}),
      this.db.collection("feedback").aggregate<{ _id: "HELPFUL" | "NOT_HELPFUL"; count: number }>([{ $group: { _id: "$rating", count: { $sum: 1 } } }]).toArray(),
    ]);
    const documentsByStatus: AdminMetrics["documents_by_status"] = { PENDING: 0, PROCESSING: 0, READY: 0, FAILED: 0 };
    for (const group of documentGroups) if (group._id in documentsByStatus) documentsByStatus[group._id] = group.count;
    const feedback = { helpful: 0, not_helpful: 0 };
    for (const group of feedbackGroups) {
      if (group._id === "HELPFUL") feedback.helpful = group.count;
      else feedback.not_helpful = group.count;
    }
    return { documents_by_status: documentsByStatus, total_users: totalUsers, total_queries: totalQueries, feedback };
  }
}

function fromFeedbackDb(record: FeedbackDb): FeedbackRecord {
  return { id: record._id.toHexString(), chat_id: record.chat_id.toHexString(), user_id: record.user_id.toHexString(), rating: record.rating, reason: record.reason, comment: record.comment, created_at: record.created_at, updated_at: record.updated_at };
}
