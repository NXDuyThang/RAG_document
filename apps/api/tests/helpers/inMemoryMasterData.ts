import { ConflictError } from "../../src/common/errors/httpErrors";
import type { CategoryRecord, DepartmentRecord, MasterDataRepository } from "../../src/domain/masterData/types";

export class InMemoryMasterData implements MasterDataRepository {
  constructor(public readonly departments: DepartmentRecord[] = [], public readonly categories: CategoryRecord[] = [], public readonly departmentUsage = new Map<string, { users?: boolean; documents?: boolean }>()) {}
  async ensureIndexes(): Promise<void> {}
  async listDepartments(status?: DepartmentRecord["status"]): Promise<DepartmentRecord[]> { return this.departments.filter((record) => !status || record.status === status); }
  async findDepartmentById(id: string): Promise<DepartmentRecord | null> { return this.departments.find((record) => record.id === id) ?? null; }
  async findDepartmentByCode(code: string): Promise<DepartmentRecord | null> { return this.departments.find((record) => record.code === code) ?? null; }
  async createDepartment(record: Omit<DepartmentRecord, "id">): Promise<DepartmentRecord> {
    if (this.departments.some((item) => item.code === record.code)) throw new ConflictError("Department code already exists");
    const created = { ...record, id: (this.departments.length + 101).toString(16).padStart(24, "0") }; this.departments.push(created); return created;
  }
  async updateDepartment(id: string, values: Partial<DepartmentRecord>): Promise<DepartmentRecord | null> { const record = this.departments.find((item) => item.id === id); if (!record) return null; Object.assign(record, values); return record; }
  async departmentHasActiveUsers(id: string): Promise<boolean> { return this.departmentUsage.get(id)?.users ?? false; }
  async departmentHasDocuments(id: string): Promise<boolean> { return this.departmentUsage.get(id)?.documents ?? false; }
  async listCategories(status?: CategoryRecord["status"]): Promise<CategoryRecord[]> { return this.categories.filter((record) => !status || record.status === status); }
  async findCategoryById(id: string): Promise<CategoryRecord | null> { return this.categories.find((record) => record.id === id) ?? null; }
  async findCategoryByCode(code: string): Promise<CategoryRecord | null> { return this.categories.find((record) => record.code === code) ?? null; }
  async createCategory(record: Omit<CategoryRecord, "id">): Promise<CategoryRecord> {
    if (this.categories.some((item) => item.code === record.code)) throw new ConflictError("Category code already exists");
    const created = { ...record, id: (this.categories.length + 201).toString(16).padStart(24, "0") }; this.categories.push(created); return created;
  }
  async updateCategory(id: string, values: Partial<CategoryRecord>): Promise<CategoryRecord | null> { const record = this.categories.find((item) => item.id === id); if (!record) return null; Object.assign(record, values); return record; }
}
