import { Collection, Db, MongoServerError, ObjectId, type Sort } from "mongodb";
import { ConflictError } from "../../common/errors/httpErrors";
import type { AuditEntry, AuditListFilter, AuditRepository, DepartmentRepository, UserListFilter, UserRecord, UserRepository } from "../../domain/auth/types";

interface UserDocument extends Omit<UserRecord, "id" | "department_id" | "created_by"> {
  _id: ObjectId;
  department_id?: ObjectId;
  created_by?: ObjectId;
}

function objectId(id: string): ObjectId | null {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}
function escapeRegex(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function fromDocument(doc: UserDocument): UserRecord {
  const { _id, department_id, created_by, ...values } = doc;
  return { ...values, id: _id.toHexString(), department_id: department_id?.toHexString(), created_by: created_by?.toHexString() };
}

export class MongoUserRepository implements UserRepository {
  private readonly users: Collection<UserDocument>;
  constructor(db: Db) { this.users = db.collection<UserDocument>("users"); }
  async ensureIndexes(): Promise<void> {
    await this.users.createIndexes([
      { key: { username: 1 }, unique: true, name: "users_username_unique" },
      { key: { email: 1 }, unique: true, sparse: true, name: "users_email_unique" },
      { key: { department_id: 1, status: 1 }, name: "users_department_status" },
      { key: { role: 1, status: 1, last_login_at: -1 }, name: "users_role_status_activity" },
    ]);
  }
  async findByLogin(identifier: string): Promise<UserRecord | null> {
    const exactEmail = { $regex: `^${escapeRegex(identifier)}$`, $options: "i" };
    const d = await this.users.findOne({ $or: [{ username: identifier }, { email: exactEmail }] });
    return d ? fromDocument(d) : null;
  }
  async findByUsername(username: string): Promise<UserRecord | null> { const d = await this.users.findOne({ username }); return d ? fromDocument(d) : null; }
  async findById(id: string): Promise<UserRecord | null> { const _id = objectId(id); if (!_id) return null; const d = await this.users.findOne({ _id }); return d ? fromDocument(d) : null; }
  async list(filter: UserListFilter): Promise<{ users: UserRecord[]; total: number }> {
    const query: Record<string, unknown> = {};
    if (filter.department_id) query.department_id = objectId(filter.department_id);
    if (filter.status) query.status = filter.status;
    if (filter.role) query.role = filter.role;
    if (filter.query) { const safeQuery = escapeRegex(filter.query); query.$or = [{ username: { $regex: safeQuery, $options: "i" } }, { display_name: { $regex: safeQuery, $options: "i" } }, { email: { $regex: safeQuery, $options: "i" } }]; }
    const direction: 1 | -1 = filter.sort_order === "asc" ? 1 : -1;
    const sort: Sort = filter.sort_by === "display_name" ? { display_name: direction, _id: 1 } : { last_login_at: direction, _id: 1 };
    const [docs, total] = await Promise.all([this.users.find(query).sort(sort).skip((filter.page - 1) * filter.limit).limit(filter.limit).toArray(), this.users.countDocuments(query)]);
    return { users: docs.map(fromDocument), total };
  }
  async create(user: Omit<UserRecord, "id">): Promise<UserRecord> {
    const doc = { ...user, _id: new ObjectId(), department_id: user.department_id ? new ObjectId(user.department_id) : undefined, created_by: user.created_by ? new ObjectId(user.created_by) : undefined } as UserDocument;
    try { await this.users.insertOne(doc); return fromDocument(doc); }
    catch (error) { if (error instanceof MongoServerError && error.code === 11000) throw new ConflictError("Tên đăng nhập hoặc email đã tồn tại"); throw error; }
  }
  async update(id: string, values: Partial<UserRecord>): Promise<UserRecord | null> {
    const _id = objectId(id); if (!_id) return null;
    const update: Record<string, unknown> = { ...values };
    delete update.id;
    const unset: Record<string, ""> = {};
    if ("department_id" in values) { if (values.department_id) update.department_id = new ObjectId(values.department_id); else { delete update.department_id; unset.department_id = ""; } }
    if ("email" in values && values.email === undefined) { delete update.email; unset.email = ""; }
    const operation = Object.keys(unset).length > 0 ? { $set: update, $unset: unset } : { $set: update };
    try { const d = await this.users.findOneAndUpdate({ _id }, operation, { returnDocument: "after" }); return d ? fromDocument(d) : null; }
    catch (error) { if (error instanceof MongoServerError && error.code === 11000) throw new ConflictError("Email đã tồn tại"); throw error; }
  }
  countActiveAdmins(): Promise<number> { return this.users.countDocuments({ role: "ADMIN", status: "ACTIVE" }); }
}

export class MongoDepartmentRepository implements DepartmentRepository {
  constructor(private readonly departments: Collection) {}
  async isActive(id: string): Promise<boolean> { const _id = objectId(id); return _id !== null && (await this.departments.countDocuments({ _id, status: "ACTIVE" }, { limit: 1 })) === 1; }
  async findActiveIdByName(name: string): Promise<string | null> {
    if (!name) return null;
    const department = await this.departments.findOne({ name, status: "ACTIVE" }, { collation: { locale: "vi", strength: 2 }, projection: { _id: 1 } });
    return department?._id.toString() ?? null;
  }
}

export class MongoAuditRepository implements AuditRepository {
  constructor(private readonly audits: Collection) {}
  async ensureIndexes() {
    await this.audits.createIndexes([
      { key: { created_at: -1, _id: -1 }, name: "audit_recent" },
      { key: { action: 1, created_at: -1, _id: -1 }, name: "audit_action_recent" },
      { key: { actor_user_id: 1, created_at: -1, _id: -1 }, name: "audit_actor_recent" },
    ]);
  }
  async list(filter: AuditListFilter) {
    const query = {
      ...(filter.action ? { action: filter.action } : {}), ...(filter.outcome ? { outcome: filter.outcome } : {}),
      ...(filter.actor_user_id ? { actor_user_id: new ObjectId(filter.actor_user_id) } : {}),
      ...(filter.resource_type ? { resource_type: { $in: [filter.resource_type, filter.resource_type.toUpperCase()] } } : {}), ...(filter.resource_id ? { resource_id: new ObjectId(filter.resource_id) } : {}),
      ...(filter.from || filter.to ? { created_at: { ...(filter.from ? { $gte: new Date(filter.from) } : {}), ...(filter.to ? { $lte: new Date(filter.to) } : {}) } } : {}),
    };
    // Deliberately exclude metadata and every non-contract field, including legacy data.
    const projection = { _id: 1, actor_user_id: 1, action: 1, resource_type: 1, resource_id: 1, request_id: 1, outcome: 1, created_at: 1 };
    const userProjection = { _id: 0, display_name: 1, username: 1 };
    const joins = [
      { $lookup: { from: "users", localField: "actor_user_id", foreignField: "_id", pipeline: [{ $project: userProjection }], as: "actor" } },
      { $lookup: { from: "documents", let: { id: "$resource_id", kind: { $toLower: "$resource_type" } }, pipeline: [
        { $match: { $expr: { $and: [{ $eq: ["$_id", "$$id"] }, { $eq: ["$$kind", "document"] }] }, deleted_at: { $exists: false } } },
        { $project: { _id: 0, title: 1, document_code: 1 } },
      ], as: "resource_document" } },
      { $lookup: { from: "users", let: { id: "$resource_id", kind: { $toLower: "$resource_type" } }, pipeline: [
        { $match: { $expr: { $and: [{ $eq: ["$_id", "$$id"] }, { $eq: ["$$kind", "user"] }] } } },
        { $project: userProjection },
      ], as: "resource_user" } },
    ];
    const searching = Boolean(filter.actor_query || filter.resource_query);
    const namedFilters = [
      ...(filter.actor_query ? [{ $or: ["actor.display_name", "actor.username"].map(field => ({ [field]: { $regex: escapeRegex(filter.actor_query!), $options: "i" } })) }] : []),
      ...(filter.resource_query ? [{ $or: ["resource_document.title", "resource_document.document_code", "resource_user.display_name", "resource_user.username"].map(field => ({ [field]: { $regex: escapeRegex(filter.resource_query!), $options: "i" } })) }] : []),
    ];
    // Filter names before pagination/counting. Default listing joins only the current page.
    // Projection on every lookup excludes credentials, metadata and document content.
    const [result] = await this.audits.aggregate([
      { $match: query }, { $project: projection },
      ...(searching ? [...joins, { $match: { $and: namedFilters } }] : []),
      { $facet: {
        entries: [{ $sort: { created_at: -1, _id: -1 } }, { $skip: (filter.page - 1) * filter.limit }, { $limit: filter.limit }, ...(searching ? [] : joins)],
        count: [{ $count: "total" }],
      } },
    ], { maxTimeMS: 10000 }).toArray();
    const rows = result?.entries ?? [];
    return { entries: rows.map((row: import("mongodb").Document) => ({ id: row._id.toHexString(), actor_user_id: row.actor_user_id?.toString(), action: String(row.action), resource_type: String(row.resource_type), resource_id: row.resource_id?.toString(), request_id: String(row.request_id), outcome: row.outcome as AuditEntry["outcome"], created_at: row.created_at as Date,
      actor_name: row.actor?.[0]?.display_name ?? null, actor_username: row.actor?.[0]?.username ?? null,
      resource_name: row.resource_document?.[0]?.title ?? row.resource_user?.[0]?.display_name ?? row.resource_user?.[0]?.username ?? null,
      resource_code: row.resource_document?.[0]?.document_code ?? row.resource_user?.[0]?.username ?? null,
    })), total: result?.count?.[0]?.total ?? 0 };
  }

  async write(entry: AuditEntry): Promise<void> {
    await this.audits.insertOne({ ...entry, actor_user_id: entry.actor_user_id ? new ObjectId(entry.actor_user_id) : undefined, resource_id: entry.resource_id && ObjectId.isValid(entry.resource_id) ? new ObjectId(entry.resource_id) : undefined });
  }
}
