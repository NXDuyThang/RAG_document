import type { MasterStatus } from "@document-rag/contracts";
import { NotFoundError, ValidationError } from "../../common/errors/AppError";
import { ConflictError, ForbiddenError } from "../../common/errors/httpErrors";
import type { UserRecord } from "../auth/types";
import type { CategoryRecord, DepartmentRecord, MasterDataRepository } from "./types";

export interface CreateDepartmentInput { name: string; code: string; parent_id?: string }
export interface UpdateDepartmentInput { name?: string; parent_id?: string | null; status?: MasterStatus }
export interface CreateCategoryInput { name: string; code: string; description?: string }
export interface UpdateCategoryInput { name?: string; description?: string | null; status?: MasterStatus }

export class MasterDataService {
  constructor(private readonly repository: MasterDataRepository) {}

  listDepartments(user: UserRecord, requestedStatus?: MasterStatus): Promise<DepartmentRecord[]> {
    return this.repository.listDepartments(user.role === "ADMIN" ? requestedStatus : "ACTIVE");
  }

  async getDepartment(id: string, user: UserRecord): Promise<DepartmentRecord> {
    const record = await this.repository.findDepartmentById(id);
    if (!record || (user.role !== "ADMIN" && record.status !== "ACTIVE")) throw new NotFoundError("Không tìm thấy phòng ban");
    return record;
  }

  async createDepartment(input: CreateDepartmentInput, user: UserRecord): Promise<DepartmentRecord> {
    this.assertAdmin(user);
    if (await this.repository.findDepartmentByCode(input.code)) throw new ConflictError("Mã phòng ban đã tồn tại");
    if (input.parent_id) await this.assertValidParent(undefined, input.parent_id);
    const now = new Date();
    return this.repository.createDepartment({ ...input, status: "ACTIVE", created_at: now, updated_at: now });
  }

  async updateDepartment(id: string, input: UpdateDepartmentInput, user: UserRecord): Promise<DepartmentRecord> {
    this.assertAdmin(user);
    const existing = await this.repository.findDepartmentById(id);
    if (!existing) throw new NotFoundError("Không tìm thấy phòng ban");
    const parentId = input.parent_id === undefined ? existing.parent_id : input.parent_id ?? undefined;
    if (input.parent_id !== undefined && parentId) await this.assertValidParent(id, parentId);
    if (input.status === "ACTIVE" && parentId) {
      const parent = await this.repository.findDepartmentById(parentId);
      if (!parent || parent.status !== "ACTIVE") throw new ValidationError("Phòng ban cha phải tồn tại và đang hoạt động");
    }
    if (input.status === "INACTIVE" && existing.status === "ACTIVE") {
      const [hasUsers, hasDocuments] = await Promise.all([this.repository.departmentHasActiveUsers(id), this.repository.departmentHasDocuments(id)]);
      if (hasUsers || hasDocuments) throw new ConflictError("Phòng ban vẫn đang được sử dụng");
    }
    const values: Partial<DepartmentRecord> = { updated_at: new Date() };
    if (input.name !== undefined) values.name = input.name;
    if (input.parent_id !== undefined) values.parent_id = parentId;
    if (input.status !== undefined) values.status = input.status;
    const updated = await this.repository.updateDepartment(id, values);
    if (!updated) throw new NotFoundError("Không tìm thấy phòng ban");
    return updated;
  }

  listCategories(user: UserRecord, requestedStatus?: MasterStatus): Promise<CategoryRecord[]> {
    return this.repository.listCategories(user.role === "ADMIN" ? requestedStatus : "ACTIVE");
  }

  async getCategory(id: string, user: UserRecord): Promise<CategoryRecord> {
    const record = await this.repository.findCategoryById(id);
    if (!record || (user.role !== "ADMIN" && record.status !== "ACTIVE")) throw new NotFoundError("Không tìm thấy danh mục");
    return record;
  }

  async createCategory(input: CreateCategoryInput, user: UserRecord): Promise<CategoryRecord> {
    this.assertAdmin(user);
    if (await this.repository.findCategoryByCode(input.code)) throw new ConflictError("Mã danh mục đã tồn tại");
    const now = new Date();
    return this.repository.createCategory({ ...input, status: "ACTIVE", created_at: now, updated_at: now });
  }

  async updateCategory(id: string, input: UpdateCategoryInput, user: UserRecord): Promise<CategoryRecord> {
    this.assertAdmin(user);
    if (!(await this.repository.findCategoryById(id))) throw new NotFoundError("Không tìm thấy danh mục");
    const values: Partial<CategoryRecord> = { updated_at: new Date() };
    if (input.name !== undefined) values.name = input.name;
    if (input.description !== undefined) values.description = input.description ?? undefined;
    if (input.status !== undefined) values.status = input.status;
    const updated = await this.repository.updateCategory(id, values);
    if (!updated) throw new NotFoundError("Không tìm thấy danh mục");
    return updated;
  }

  private assertAdmin(user: UserRecord): void { if (user.role !== "ADMIN") throw new ForbiddenError(); }

  private async assertValidParent(departmentId: string | undefined, parentId: string): Promise<void> {
    if (departmentId === parentId) throw new ValidationError("Phòng ban không thể tự làm cha của nó");
    let current = await this.repository.findDepartmentById(parentId);
    if (!current || current.status !== "ACTIVE") throw new ValidationError("Phòng ban cha phải tồn tại và đang hoạt động");
    const visited = new Set<string>();
    while (current) {
      if (current.id === departmentId) throw new ValidationError("Cấp bậc phòng ban không được chứa vòng lặp");
      if (!current.parent_id) return;
      if (visited.has(current.id)) throw new ValidationError("Cấp bậc phòng ban chứa vòng lặp");
      visited.add(current.id);
      current = await this.repository.findDepartmentById(current.parent_id);
      if (!current) throw new ValidationError("Cấp bậc phòng ban chứa một phòng ban cha không tồn tại");
    }
  }
}
