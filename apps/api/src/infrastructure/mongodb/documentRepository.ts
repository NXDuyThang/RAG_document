import { Collection, Db, MongoServerError, ObjectId, Filter } from "mongodb";
import { ConflictError } from "../../common/errors/httpErrors";
import { DocumentCodeConflictError, submissionOnlyStatuses } from "../../domain/documents/types";
import { fileVersionChanges } from "../../domain/documents/documentFileVersions";
import type { DocumentBookmarkRepository, DocumentListFilter, DocumentRecord, DocumentRepository, RecentlyOpenedRepository, SubmissionFilters, SubmissionList } from "../../domain/documents/types";
interface Doc extends Omit<DocumentRecord, "id" | "category_id" | "department_id" | "allowed_department_ids" | "allowed_user_ids" | "created_by" | "deleted_by"> { _id: ObjectId; category_id: ObjectId; department_id: ObjectId; allowed_department_ids: ObjectId[]; allowed_user_ids: ObjectId[]; created_by: ObjectId; deleted_by?: ObjectId }
const oid = (id: string) => ObjectId.isValid(id) ? new ObjectId(id) : null;
function from(d: Doc & { _active?: boolean }): DocumentRecord { const { _active, ...rest } = d; void _active; return { ...rest, id: d._id.toHexString(), category_id: d.category_id.toHexString(), department_id: d.department_id.toHexString(), allowed_department_ids: d.allowed_department_ids.map(String), allowed_user_ids: d.allowed_user_ids.map(String), created_by: d.created_by.toHexString(), deleted_by: d.deleted_by?.toHexString() }; }
export class MongoDocumentRepository implements DocumentRepository {
  private readonly documents: Collection<Doc>; private readonly chunks: Collection; private readonly relations: Collection; private readonly extractions: Collection; private readonly contents: Collection; private readonly recentlyOpened: Collection; private readonly bookmarks: Collection; private readonly publicShares: Collection;
  constructor(db: Db) { this.documents = db.collection<Doc>("documents"); this.chunks = db.collection("document_chunks"); this.relations = db.collection("document_relations"); this.extractions = db.collection("document_extractions"); this.contents = db.collection("document_contents"); this.recentlyOpened = db.collection("recently_opened_documents"); this.bookmarks = db.collection("document_bookmarks"); this.publicShares = db.collection("document_public_shares"); }
  async ensureIndexes() { await this.documents.createIndexes([{ key: { checksum_sha256: 1 }, unique: true, partialFilterExpression: { _active: true }, name: "documents_checksum_unique" }, { key: { document_code: 1 }, unique: true, partialFilterExpression: { document_code: { $exists: true }, _active: true }, name: "documents_code_unique" }, { key: { status: 1, access_level: 1, department_id: 1 }, name: "documents_access" }, { key: { created_by: 1, submitted_at: -1, _id: 1 }, partialFilterExpression: { submitted_at: { $exists: true } }, name: "document_submissions_owner" }, { key: { submitted_at: -1, _id: 1 }, partialFilterExpression: { submitted_at: { $exists: true } }, name: "document_submissions_queue" }]); }
  async list(filter: DocumentListFilter, accessFilter: Record<string, unknown>, ownerId?: string) {
    const query: Filter<Doc> = { $and: [accessFilter as Filter<Doc>], deleted_at: { $exists: false } };
    if (filter.department_id && oid(filter.department_id)) query.department_id = oid(filter.department_id)!;
    if (filter.category_id && oid(filter.category_id)) query.category_id = oid(filter.category_id)!;
    query.status = { $nin: [...submissionOnlyStatuses], ...(filter.status ? { $eq: filter.status } : {}) };
    const fileTypes = filter.file_types ?? (filter.file_type ? [filter.file_type] : []);
    if (fileTypes.length === 1) query.file_type = fileTypes[0];
    else if (fileTypes.length > 1) query.file_type = { $in: fileTypes };
    if (filter.access_level) query.access_level = filter.access_level;
    if (filter.created_from || filter.created_to) query.created_at = { ...(filter.created_from ? { $gte: filter.created_from } : {}), ...(filter.created_to ? { $lte: filter.created_to } : {}) };
    if (filter.query) {
      const literal = { $regex: escapeRegex(filter.query), $options: "i" };
      if (filter.search_by === "title_or_code") query.$or = [
        { title: { $regex: vietnameseTitlePattern(filter.query), $options: "i" } },
        { document_code: literal },
      ];
      else query.title = literal;
    }
    const sortBy = filter.sort_by ?? "updated_at";
    const direction = filter.sort_order === "asc" ? 1 : -1;
    const sort = { [sortBy]: direction, _id: 1 } as const;
    if (filter.personal_view) {
      const userId = ownerId && oid(ownerId);
      if (!userId) return { documents: [], total: 0 };
      const source = filter.personal_view === "bookmarks" ? "document_bookmarks" : "document_follows";
      const [result] = await this.documents.aggregate<{ docs: Doc[]; count: { total: number }[] }>([
        { $match: { $and: [query, { status: "READY" }] } },
        { $lookup: { from: source, localField: "_id", foreignField: "document_id", pipeline: [{ $match: { user_id: userId } }, { $limit: 1 }], as: "personal_match" } },
        { $match: { "personal_match.0": { $exists: true } } },
        { $unset: "personal_match" },
        { $facet: { docs: [{ $sort: sort }, { $skip: (filter.page - 1) * filter.limit }, { $limit: filter.limit }], count: [{ $count: "total" }] } },
      ], sortBy === "title" ? { collation: { locale: "vi", strength: 1, numericOrdering: true } } : {}).toArray();
      return { documents: (result?.docs ?? []).map(from), total: result?.count[0]?.total ?? 0 };
    }
    const cursor = this.documents.find(query).sort(sort);
    if (sortBy === "title") cursor.collation({ locale: "vi", strength: 1, numericOrdering: true });
    const [docs, total] = await Promise.all([cursor.skip((filter.page - 1) * filter.limit).limit(filter.limit).toArray(), this.documents.countDocuments(query)]);
    return { documents: docs.map(from), total };
  }
  async findById(id: string) { const _id = oid(id); if (!_id) return null; const d = await this.documents.findOne({ _id }); return d ? from(d) : null; }
  async listSubmissions(ownerId: string | undefined, page: number, limit: number, readable?: Record<string, unknown>, status?: DocumentRecord["status"], filters?: SubmissionFilters): Promise<SubmissionList> {
    const query = { submitted_at: { $exists: true }, deleted_at: { $exists: false }, ...(status ? { status } : {}), ...(ownerId ? { created_by: new ObjectId(ownerId), $or: [{ review_decision: { $ne: "APPROVED" } }, readable ?? { _id: { $exists: false } }] } : {}) };
    if (filters) {
      const initial: Filter<Doc> = { submitted_at: { $exists: true }, deleted_at: { $exists: false } };
      if (filters.department_id) initial.department_id = new ObjectId(filters.department_id);
      if (filters.query) initial.$or = [
        { title: { $regex: vietnameseTitlePattern(filters.query), $options: "i" } },
        { document_code: { $regex: escapeRegex(filters.query), $options: "i" } },
      ];
      const sender = filters.sender;
      const [result] = await this.documents.aggregate<{ rows: Doc[]; counts: { _id: DocumentRecord["status"]; count: number }[] }>([
        { $match: initial },
        ...(sender ? [
          { $lookup: { from: "users", localField: "created_by", foreignField: "_id", as: "submitter" } },
          { $match: { $or: [
            { "submitter.display_name": { $regex: vietnameseTitlePattern(sender), $options: "i" } },
            { "submitter.username": { $regex: escapeRegex(sender), $options: "i" } },
          ] } },
          { $unset: "submitter" },
        ] : []),
        { $facet: {
          rows: [...(status ? [{ $match: { status } }] : []), { $sort: { submitted_at: -1, _id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
          counts: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        } },
      ]).toArray();
      const counts: NonNullable<SubmissionList["counts"]> = { ALL: 0 };
      for (const entry of result?.counts ?? []) { counts[entry._id] = entry.count; counts.ALL = (counts.ALL ?? 0) + entry.count; }
      return { documents: (result?.rows ?? []).map(from), total: counts[status ?? "ALL"] ?? 0, counts };
    }
    const [rows, total] = await Promise.all([this.documents.find(query).sort({ submitted_at: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).toArray(), this.documents.countDocuments(query)]);
    return { documents: rows.map(from), total };
  }
  async updateSubmission(previous: DocumentRecord, values: Partial<DocumentRecord>) {
    if (!["PENDING_REVIEW", "REJECTED"].includes(previous.status)) return null;
    const update: Record<string, unknown> = { ...values }; delete update.id;
    const unset: Record<string, ""> = {};
    for (const key of Object.keys(update)) if (update[key] === undefined) { delete update[key]; unset[key] = ""; }
    for (const key of ["category_id", "department_id"]) if (typeof update[key] === "string") update[key] = new ObjectId(update[key] as string);
    for (const key of ["allowed_department_ids", "allowed_user_ids"]) if (Array.isArray(update[key])) update[key] = (update[key] as string[]).map(value => new ObjectId(value));
    try {
      const result = await this.documents.findOneAndUpdate({ _id: new ObjectId(previous.id), submitted_at: { $exists: true }, created_by: new ObjectId(previous.created_by), deleted_at: { $exists: false }, status: previous.status, updated_at: previous.updated_at }, { $set: update, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { returnDocument: "after" });
      return result ? from(result) : null;
    } catch (error) { if (error instanceof MongoServerError && error.code === 11000) throw new ConflictError("Mã tài liệu hoặc tệp đã tồn tại"); throw error; }
  }
  async findByCode(code: string) { const d = await this.documents.findOne({ document_code: code, deleted_at: { $exists: false } }); return d ? from(d) : null; }
  async create(record: Omit<DocumentRecord, "id">) { const d = { ...record, _active: true, _id: new ObjectId(), category_id: new ObjectId(record.category_id), department_id: new ObjectId(record.department_id), allowed_department_ids: record.allowed_department_ids.map((x) => new ObjectId(x)), allowed_user_ids: record.allowed_user_ids.map((x) => new ObjectId(x)), created_by: new ObjectId(record.created_by) } as unknown as Doc; try { await this.documents.insertOne(d); return from(d); } catch (e) { if (e instanceof MongoServerError && e.code === 11000) { if (e.keyPattern?.document_code) throw new DocumentCodeConflictError(); throw new ConflictError("Tệp này đã tồn tại"); } throw e; } }
  async update(id: string, values: Partial<DocumentRecord>) { const _id = oid(id); if (!_id) return null; const update: Record<string, unknown> = { ...values }; delete update.id; for (const key of ["category_id", "department_id"]) if (typeof update[key] === "string") update[key] = new ObjectId(update[key] as string); if (Array.isArray(update.allowed_department_ids)) update.allowed_department_ids = update.allowed_department_ids.map((x) => new ObjectId(x as string)); if (Array.isArray(update.allowed_user_ids)) update.allowed_user_ids = update.allowed_user_ids.map((x) => new ObjectId(x as string)); const d = await this.documents.findOneAndUpdate({ _id, deleted_at: { $exists: false } }, { $set: update, $unset: values.validity === undefined && values.processing_error === undefined ? { processing_error: "" } : {} }, { returnDocument: "after" }); return d ? from(d) : null; }
  async replaceFileVersion(previous: DocumentRecord, replacement: import("../../domain/documents/types").DocumentFileReplacement) {
    const { archive, values, unset } = fileVersionChanges(previous, replacement);
    try {
      const result = await this.documents.findOneAndUpdate({
        _id: new ObjectId(previous.id), deleted_at: { $exists: false }, status: { $in: ["READY", "FAILED"] },
        updated_at: previous.updated_at, checksum_sha256: previous.checksum_sha256,
        $expr: { $eq: [{ $ifNull: ["$file_revision", 0] }, previous.file_revision ?? 0] },
      }, { $set: values as Record<string, unknown>, $unset: unset, $push: { file_versions: archive } }, { returnDocument: "after" });
      return result ? from(result) : null;
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) throw new ConflictError("Replacement file checksum already exists");
      throw error;
    }
  }
  async softDelete(id: string, actor: string) { const _id = oid(id); const actorId = oid(actor); if (!_id || !actorId) return null; const d = await this.documents.findOneAndUpdate({ _id, deleted_at: { $exists: false } }, { $set: { deleted_at: new Date(), deleted_by: actorId, cleanup_pending: true, updated_at: new Date() }, $unset: { _active: "" } }, { returnDocument: "after" }); return d ? from(d) : null; }
  async retryFailed(id: string) { const _id = oid(id); if (!_id) return null; const d = await this.documents.findOneAndUpdate({ _id, status: "FAILED", deleted_at: { $exists: false } }, { $set: { status: "PENDING", processing_resume: true, processing_recoveries: 0, updated_at: new Date() }, $unset: { processing_progress: "", processing_error: "", processing_lease_id: "", processing_lease_expires_at: "" } }, { returnDocument: "after" }); return d ? from(d) : null; }
  async cleanupResources(id: string) {
    await this.cleanupDependents(id);
    const _id = oid(id);
    if (_id) await this.documents.deleteOne({ _id, cleanup_pending: true });
  }
  async cleanupDependents(id: string) { const documentId = oid(id); if (!documentId) return; await Promise.all([this.chunks.deleteMany({ document_id: documentId }), this.relations.deleteMany({ $or: [{ source_document_id: documentId }, { target_document_id: documentId }] }), this.extractions.deleteMany({ document_id: documentId }), this.contents.deleteMany({ document_id: documentId }), this.recentlyOpened.deleteMany({ document_id: documentId }), this.bookmarks.deleteMany({ document_id: documentId }), this.publicShares.deleteMany({ document_id: documentId })]); }
  async completeCleanup() { /* No-op for hard delete */ }
  async failCleanup(id: string, error: { code: string; message: string }) { const _id = oid(id); if (!_id) return; await this.documents.updateOne({ _id, deleted_at: { $exists: true } }, { $set: { cleanup_pending: true, cleanup_error: error, updated_at: new Date() } }); }
}

function escapeRegex(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"); }

const vietnameseVowels = [
  "aàáảãạăằắẳẵặâầấẩẫậ", "eèéẻẽẹêềếểễệ", "iìíỉĩị",
  "oòóỏõọôồốổỗộơờớởỡợ", "uùúủũụưừứửữự", "yỳýỷỹỵ",
];
const vietnameseMarks = "[\u0300\u0301\u0302\u0303\u0306\u0309\u031b\u0323]*";

/** Match composed and decomposed Vietnamese titles, including already stored documents. */
function vietnameseTitlePattern(value: string): string {
  return [...value.normalize("NFC")].map(character => {
    const lower = character.toLocaleLowerCase("vi");
    if (lower === "d" || lower === "đ") return "[dđ]";
    const vowels = vietnameseVowels.find(group => group.includes(lower));
    return vowels ? `[${vowels}]${vietnameseMarks}` : escapeRegex(character);
  }).join("");
}

interface RecentlyOpenedDoc { _id?: ObjectId; user_id: ObjectId; document_id: ObjectId; opened_at: Date; created_at: Date }
export class MongoRecentlyOpenedRepository implements RecentlyOpenedRepository {
  private readonly views: Collection<RecentlyOpenedDoc>;
  constructor(private readonly db: Db) { this.views = db.collection<RecentlyOpenedDoc>("recently_opened_documents"); }
  async ensureIndexes() { await this.views.createIndexes([{ key: { user_id: 1, document_id: 1 }, unique: true, name: "recently_opened_user_document_unique" }, { key: { user_id: 1, opened_at: -1 }, name: "recently_opened_user_time" }]); }
  async recordOpen(userId: string, documentId: string, openedAt: Date) {
    const user_id = oid(userId); const document_id = oid(documentId);
    if (!user_id || !document_id) return;
    await this.views.updateOne({ user_id, document_id }, { $set: { opened_at: openedAt }, $setOnInsert: { created_at: openedAt } }, { upsert: true });
  }
  async listRecent(userId: string, limit: number, accessFilter: Record<string, unknown>) {
    const user_id = oid(userId); if (!user_id) return [];
    const rows = await this.views.aggregate<Doc & { recently_opened_at: Date }>([
      { $match: { user_id } },
      { $sort: { opened_at: -1 } },
      { $lookup: { from: "documents", localField: "document_id", foreignField: "_id", as: "document" } },
      { $unwind: "$document" },
      { $replaceRoot: { newRoot: { $mergeObjects: ["$document", { recently_opened_at: "$opened_at" }] } } },
      { $match: { ...accessFilter, deleted_at: { $exists: false } } },
      { $limit: limit },
    ]).toArray();
    return rows.map(({ recently_opened_at, ...document }) => ({ document: from(document as Doc), opened_at: recently_opened_at }));
  }
}

interface BookmarkDoc { _id?: ObjectId; user_id: ObjectId; document_id: ObjectId; bookmarked_at: Date }
export class MongoDocumentBookmarkRepository implements DocumentBookmarkRepository {
  private readonly bookmarks: Collection<BookmarkDoc>;
  constructor(private readonly db: Db) { this.bookmarks = db.collection<BookmarkDoc>("document_bookmarks"); }
  async ensureIndexes() { await this.bookmarks.createIndexes([{ key: { user_id: 1, document_id: 1 }, unique: true, name: "document_bookmarks_user_document_unique" }, { key: { user_id: 1, bookmarked_at: -1 }, name: "document_bookmarks_user_time" }]); }
  async add(userId: string, documentId: string, bookmarkedAt: Date) { const user_id = oid(userId); const document_id = oid(documentId); if (!user_id || !document_id) return; await this.bookmarks.updateOne({ user_id, document_id }, { $setOnInsert: { bookmarked_at: bookmarkedAt } }, { upsert: true }); }
  async remove(userId: string, documentId: string) { const user_id = oid(userId); const document_id = oid(documentId); if (!user_id || !document_id) return; await this.bookmarks.deleteOne({ user_id, document_id }); }
  async list(userId: string, limit: number, accessFilter: Record<string, unknown>) { const user_id = oid(userId); if (!user_id) return []; const rows = await this.bookmarks.aggregate<Doc & { bookmarked_at: Date }>([{ $match: { user_id } }, { $sort: { bookmarked_at: -1 } }, { $lookup: { from: "documents", localField: "document_id", foreignField: "_id", as: "document" } }, { $unwind: "$document" }, { $replaceRoot: { newRoot: { $mergeObjects: ["$document", { bookmarked_at: "$bookmarked_at" }] } } }, { $match: { ...accessFilter, deleted_at: { $exists: false } } }, { $limit: limit }]).toArray(); return rows.map(({ bookmarked_at, ...document }) => ({ document: from(document as Doc), bookmarked_at })); }
}
