import { Collection, Db, ObjectId } from "mongodb";
import type { ChatRecordInput, ChatRepository } from "../../domain/rag/types";
import type { ChatHistoryRepository, ChatListQuery, ChatSessionRecord, StoredChatRecord } from "../../domain/history/types";

interface ChatDb extends Omit<ChatRecordInput, "user_id" | "retrieved_chunk_ids" | "citations" | "answer_document_ids"> {
  _id: ObjectId;
  user_id: ObjectId;
  retrieved_chunk_ids: ObjectId[];
  answer_document_ids?: ObjectId[];
  citations: Array<Omit<ChatRecordInput["citations"][number], "document_id" | "chunk_id" | "related_document_id" | "relation_id"> & { document_id: ObjectId; chunk_id: ObjectId | null; related_document_id?: ObjectId; relation_id?: ObjectId }>;
  session_title?: string;
  pinned?: boolean;
  hidden?: boolean;
  expires_at?: Date;
}

export class MongoChatRepository implements ChatRepository, ChatHistoryRepository {
  private readonly chats: Collection<ChatDb>;
  constructor(db: Db, private readonly retentionDays = 90) { this.chats = db.collection<ChatDb>("chats"); }

  async ensureIndexes(): Promise<void> {
    await this.chats.updateMany({ expires_at: { $exists: false } }, [{ $set: { expires_at: { $dateAdd: { startDate: "$created_at", unit: "day", amount: this.retentionDays } } } }]);
    await this.chats.createIndexes([
      { key: { user_id: 1, created_at: -1, _id: -1 }, name: "chats_user_timeline_v2" },
      { key: { session_id: 1, created_at: -1, _id: -1 }, name: "chats_session_timeline_v2" },
      { key: { created_at: -1, _id: -1 }, name: "chats_admin_timeline" },
      { key: { expires_at: 1 }, expireAfterSeconds: 0, name: "chats_retention_ttl" },
    ]);
  }

  async create(input: ChatRecordInput): Promise<{ id: string }> {
    const previous = await this.chats.findOne({
      user_id: new ObjectId(input.user_id), session_id: input.session_id, expires_at: { $gt: new Date() },
    }, { sort: { created_at: -1, _id: -1 }, projection: { session_title: 1, pinned: 1 } });
    const document: Omit<ChatDb, "_id"> = {
      ...input,
      session_title: previous?.session_title, pinned: previous?.pinned ?? false,
      user_id: new ObjectId(input.user_id),
      retrieved_chunk_ids: input.retrieved_chunk_ids.map((id) => new ObjectId(id)),
      answer_document_ids: input.answer_document_ids?.map((id) => new ObjectId(id)),
      citations: input.citations.map((citation) => ({ ...citation, document_id: new ObjectId(citation.document_id), chunk_id: citation.chunk_id ? new ObjectId(citation.chunk_id) : null, related_document_id: citation.related_document_id ? new ObjectId(citation.related_document_id) : undefined, relation_id: citation.relation_id ? new ObjectId(citation.relation_id) : undefined })),
      expires_at: new Date(input.created_at.getTime() + this.retentionDays * 86_400_000),
    };
    const result = await this.chats.insertOne(document as ChatDb);
    return { id: result.insertedId.toHexString() };
  }

  async findLatestBySession(userId: string, sessionId: string): Promise<ChatRecordInput | null> {
    const chat = await this.chats.findOne({ hidden: { $ne: true }, user_id: new ObjectId(userId), session_id: sessionId, status: { $ne: "CONVERSATION" }, expires_at: { $gt: new Date() } }, { sort: { created_at: -1, _id: -1 } });
    return chat ? this.fromDb(chat) : null;
  }

  async findRecentBySession(userId: string, sessionId: string, limit: number) {
    const rows = await this.chats.find({ hidden: { $ne: true }, user_id: new ObjectId(userId), session_id: sessionId, expires_at: { $gt: new Date() }, status: { $in: ["COMPLETED", "CATALOG", "CONVERSATION"] } }).sort({ created_at: -1, _id: -1 }).limit(limit).toArray();
    return rows.map((row) => this.fromDb(row));
  }

  async findLatestTurnBySession(userId: string, sessionId: string) {
    const chat = await this.chats.findOne({ hidden: { $ne: true }, user_id: new ObjectId(userId), session_id: sessionId, expires_at: { $gt: new Date() } }, { sort: { created_at: -1, _id: -1 } });
    return chat ? this.fromDb(chat) : null;
  }

  async list(query: ChatListQuery & { owner_user_id?: string }): Promise<{ chats: StoredChatRecord[]; total: number }> {
    const filter: Record<string, unknown> = { hidden: { $ne: true } };
    if (query.owner_user_id) filter.user_id = new ObjectId(query.owner_user_id);
    if (query.session_id) filter.session_id = query.session_id;
    if (query.session_id) filter.expires_at = { $gt: new Date() };
    const [chats, total] = await Promise.all([
      this.chats.find(filter).sort({ created_at: -1, _id: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).toArray(),
      this.chats.countDocuments(filter),
    ]);
    return { chats: chats.map((chat) => this.fromDb(chat)), total };
  }

  async changeSession(owner: string, id: string, change: import("../../domain/history/types").SessionChange) {
    const filter = { user_id: new ObjectId(owner), session_id: id, expires_at: { $gt: new Date() },
      hidden: change.deleted === false ? true : { $ne: true } };
    const fields = change.deleted !== undefined ? { hidden: change.deleted }
      : change.title !== undefined ? { session_title: change.title } : { pinned: change.pinned };
    const result = await this.chats.updateMany(filter, { $set: fields });
    return result.matchedCount > 0;
  }

  async listSessions(query: ChatListQuery & { owner_user_id: string }): Promise<{ sessions: ChatSessionRecord[]; total: number }> {
    const result = await this.chats.aggregate<{ sessions: ChatSessionRecord[]; total: Array<{ count: number }> }>([
      { $match: { hidden: { $ne: true }, user_id: new ObjectId(query.owner_user_id), ...(query.session_id ? { session_id: query.session_id } : {}), expires_at: { $gt: new Date() } } },
      { $sort: { created_at: 1, _id: 1 } },
      { $group: { _id: "$session_id", title: { $first: { $ifNull: ["$session_title", "$question"] } }, pinned: { $first: { $ifNull: ["$pinned", false] } }, created_at: { $first: "$created_at" }, updated_at: { $last: "$created_at" }, turn_count: { $sum: 1 } } },
      ...(query.q ? [{ $match: { title: { $regex: query.q.replace(/[.*+?^$(){}|[\]\\]/gu, "\\$&"), $options: "i" } } }] : []),
      { $sort: { pinned: -1, updated_at: -1, _id: 1 } },
      { $facet: {
        sessions: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }, { $project: { _id: 0, session_id: "$_id", pinned: 1, title: 1, created_at: 1, updated_at: 1, turn_count: 1 } }],
        total: [{ $count: "count" }],
      } },
    ]).toArray();
    return { sessions: result[0]?.sessions ?? [], total: result[0]?.total[0]?.count ?? 0 };
  }

  async findById(id: string): Promise<StoredChatRecord | null> {
    if (!ObjectId.isValid(id)) return null;
    const chat = await this.chats.findOne({ _id: new ObjectId(id), hidden: { $ne: true } });
    return chat ? this.fromDb(chat) : null;
  }

  private fromDb(chat: ChatDb): StoredChatRecord {
    return {
      ...chat,
      id: chat._id.toHexString(),
      user_id: chat.user_id.toHexString(),
      retrieved_chunk_ids: chat.retrieved_chunk_ids.map((id) => id.toHexString()),
      answer_document_ids: chat.answer_document_ids?.map((id) => id.toHexString()),
      citations: chat.citations.map((citation) => ({ ...citation, document_id: citation.document_id.toHexString(), chunk_id: citation.chunk_id?.toHexString() ?? null, related_document_id: citation.related_document_id?.toHexString(), relation_id: citation.relation_id?.toHexString() })),
      expires_at: chat.expires_at ?? new Date(chat.created_at.getTime() + this.retentionDays * 86_400_000),
    };
  }
}
