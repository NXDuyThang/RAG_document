import { Collection, Db, MongoServerError, ObjectId } from "mongodb";
import { ConflictError } from "../../common/errors/httpErrors";
import type { CategoryRecord, DepartmentRecord, MasterDataRepository } from "../../domain/masterData/types";

interface DepartmentDocument extends Omit<DepartmentRecord, "id" | "parent_id"> { _id: ObjectId; parent_id?: ObjectId }
interface CategoryDocument extends Omit<CategoryRecord, "id"> { _id: ObjectId }

function objectId(id: string): ObjectId | null { return ObjectId.isValid(id) ? new ObjectId(id) : null; }
function departmentFromDocument(document: DepartmentDocument): DepartmentRecord {
  const { _id, parent_id, ...values } = document;
  return { ...values, id: _id.toHexString(), parent_id: parent_id?.toHexString() };
}
function categoryFromDocument(document: CategoryDocument): CategoryRecord {
  const { _id, ...values } = document;
  return { ...values, id: _id.toHexString() };
}
function mapDuplicate(error: unknown, resource: string): never {
  if (error instanceof MongoServerError && error.code === 11000) throw new ConflictError(`${resource} code already exists`);
  throw error;
}

export class MongoMasterDataRepository implements MasterDataRepository {
  private readonly departments: Collection<DepartmentDocument>;
  private readonly categories: Collection<CategoryDocument>;
  private readonly users: Collection;
  private readonly documents: Collection;

  constructor(db: Db) {
    this.departments = db.collection<DepartmentDocument>("departments");
    this.categories = db.collection<CategoryDocument>("categories");
    this.users = db.collection("users");
    this.documents = db.collection("documents");
  }

  async ensureIndexes(): Promise<void> {
    await Promise.all([
      this.departments.createIndexes([{ key: { code: 1 }, unique: true, name: "departments_code_unique" }, { key: { status: 1, name: 1 }, name: "departments_status_name" }]),
      this.categories.createIndex({ code: 1 }, { unique: true, name: "categories_code_unique" }),
    ]);
  }

  async listDepartments(status?: DepartmentRecord["status"]): Promise<DepartmentRecord[]> {
    const records = await this.departments.find(status ? { status } : {}).sort({ name: 1 }).toArray();
    return records.map(departmentFromDocument);
  }
  async findDepartmentById(id: string): Promise<DepartmentRecord | null> { const _id = objectId(id); if (!_id) return null; const record = await this.departments.findOne({ _id }); return record ? departmentFromDocument(record) : null; }
  async findDepartmentByCode(code: string): Promise<DepartmentRecord | null> { const record = await this.departments.findOne({ code }); return record ? departmentFromDocument(record) : null; }
  async createDepartment(record: Omit<DepartmentRecord, "id">): Promise<DepartmentRecord> {
    const document = { ...record, _id: new ObjectId(), parent_id: record.parent_id ? new ObjectId(record.parent_id) : undefined } as DepartmentDocument;
    try { await this.departments.insertOne(document); return departmentFromDocument(document); } catch (error) { return mapDuplicate(error, "Department"); }
  }
  async updateDepartment(id: string, values: Partial<DepartmentRecord>): Promise<DepartmentRecord | null> {
    const _id = objectId(id); if (!_id) return null;
    const update: Record<string, unknown> = { ...values }; delete update.id;
    const unset: Record<string, ""> = {};
    if ("parent_id" in values) { if (values.parent_id) update.parent_id = new ObjectId(values.parent_id); else { delete update.parent_id; unset.parent_id = ""; } }
    const operation = Object.keys(unset).length ? { $set: update, $unset: unset } : { $set: update };
    const record = await this.departments.findOneAndUpdate({ _id }, operation, { returnDocument: "after" });
    return record ? departmentFromDocument(record) : null;
  }
  async departmentHasActiveUsers(id: string): Promise<boolean> { const departmentId = objectId(id); return departmentId !== null && await this.users.countDocuments({ department_id: departmentId, status: "ACTIVE" }, { limit: 1 }) > 0; }
  async departmentHasDocuments(id: string): Promise<boolean> { const departmentId = objectId(id); return departmentId !== null && await this.documents.countDocuments({ department_id: departmentId, deleted_at: { $exists: false } }, { limit: 1 }) > 0; }

  async listCategories(status?: CategoryRecord["status"]): Promise<CategoryRecord[]> { const records = await this.categories.find(status ? { status } : {}).sort({ name: 1 }).toArray(); return records.map(categoryFromDocument); }
  async findCategoryById(id: string): Promise<CategoryRecord | null> { const _id = objectId(id); if (!_id) return null; const record = await this.categories.findOne({ _id }); return record ? categoryFromDocument(record) : null; }
  async findCategoryByCode(code: string): Promise<CategoryRecord | null> { const record = await this.categories.findOne({ code }); return record ? categoryFromDocument(record) : null; }
  async createCategory(record: Omit<CategoryRecord, "id">): Promise<CategoryRecord> {
    const document = { ...record, _id: new ObjectId() } as CategoryDocument;
    try { await this.categories.insertOne(document); return categoryFromDocument(document); } catch (error) { return mapDuplicate(error, "Category"); }
  }
  async updateCategory(id: string, values: Partial<CategoryRecord>): Promise<CategoryRecord | null> {
    const _id = objectId(id); if (!_id) return null;
    const update: Record<string, unknown> = { ...values }; delete update.id;
    const unset: Record<string, ""> = {};
    if ("description" in values && values.description === undefined) { delete update.description; unset.description = ""; }
    const operation = Object.keys(unset).length ? { $set: update, $unset: unset } : { $set: update };
    const record = await this.categories.findOneAndUpdate({ _id }, operation, { returnDocument: "after" });
    return record ? categoryFromDocument(record) : null;
  }
}
