import type { CategoryDto, DepartmentDto, MasterStatus } from "@document-rag/contracts";

export interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  parent_id?: string;
  status: MasterStatus;
  created_at: Date;
  updated_at: Date;
}

export interface CategoryRecord {
  id: string;
  name: string;
  code: string;
  description?: string;
  status: MasterStatus;
  created_at: Date;
  updated_at: Date;
}

export interface MasterDataRepository {
  ensureIndexes(): Promise<void>;
  listDepartments(status?: MasterStatus): Promise<DepartmentRecord[]>;
  findDepartmentById(id: string): Promise<DepartmentRecord | null>;
  findDepartmentByCode(code: string): Promise<DepartmentRecord | null>;
  createDepartment(record: Omit<DepartmentRecord, "id">): Promise<DepartmentRecord>;
  updateDepartment(id: string, values: Partial<DepartmentRecord>): Promise<DepartmentRecord | null>;
  departmentHasActiveUsers(id: string): Promise<boolean>;
  departmentHasDocuments(id: string): Promise<boolean>;
  listCategories(status?: MasterStatus): Promise<CategoryRecord[]>;
  findCategoryById(id: string): Promise<CategoryRecord | null>;
  findCategoryByCode(code: string): Promise<CategoryRecord | null>;
  createCategory(record: Omit<CategoryRecord, "id">): Promise<CategoryRecord>;
  updateCategory(id: string, values: Partial<CategoryRecord>): Promise<CategoryRecord | null>;
}

export function toDepartmentDto(record: DepartmentRecord): DepartmentDto {
  return { id: record.id, name: record.name, code: record.code, parent_id: record.parent_id ?? null, status: record.status, created_at: record.created_at.toISOString(), updated_at: record.updated_at.toISOString() };
}

export function toCategoryDto(record: CategoryRecord): CategoryDto {
  return { id: record.id, name: record.name, code: record.code, description: record.description ?? null, status: record.status, created_at: record.created_at.toISOString(), updated_at: record.updated_at.toISOString() };
}
