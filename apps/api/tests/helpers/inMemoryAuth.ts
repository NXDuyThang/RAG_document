import type { AuditEntry, AuditRepository, DepartmentRepository, UserListFilter, UserRecord, UserRepository } from "../../src/domain/auth/types";
import { ConflictError } from "../../src/common/errors/httpErrors";

export class InMemoryUsers implements UserRepository {
  constructor(public readonly records: UserRecord[]) {}
  async ensureIndexes(): Promise<void> {}
  async findByLogin(identifier: string): Promise<UserRecord | null> { return this.records.find((user) => user.username === identifier || user.email?.toLowerCase() === identifier) ?? null; }
  async findByUsername(username: string): Promise<UserRecord | null> { return this.records.find((user) => user.username === username) ?? null; }
  async findById(id: string): Promise<UserRecord | null> { return this.records.find((user) => user.id === id) ?? null; }
  async list(filter: UserListFilter): Promise<{ users: UserRecord[]; total: number }> {
    const matches = this.records.filter((user) => (!filter.department_id || user.department_id === filter.department_id) && (!filter.status || user.status === filter.status) && (!filter.role || user.role === filter.role) && (!filter.query || `${user.username} ${user.display_name} ${user.email ?? ""}`.toLowerCase().includes(filter.query.toLowerCase())));
    matches.sort((a, b) => {
      const left = filter.sort_by === "display_name" ? a.display_name : a.last_login_at?.toISOString() ?? "";
      const right = filter.sort_by === "display_name" ? b.display_name : b.last_login_at?.toISOString() ?? "";
      return left.localeCompare(right, "vi") * (filter.sort_order === "asc" ? 1 : -1);
    });
    return { users: matches.slice((filter.page - 1) * filter.limit, filter.page * filter.limit), total: matches.length };
  }
  async create(user: Omit<UserRecord, "id">): Promise<UserRecord> {
    if (this.records.some((item) => item.username === user.username || (user.email && item.email === user.email))) throw new ConflictError("Username or email already exists");
    const created = { ...user, id: (this.records.length + 10).toString(16).padStart(24, "0") }; this.records.push(created); return created;
  }
  async update(id: string, values: Partial<UserRecord>): Promise<UserRecord | null> { const user = this.records.find((item) => item.id === id); if (!user) return null; Object.assign(user, values); return user; }
  async countActiveAdmins(): Promise<number> { return this.records.filter((user) => user.role === "ADMIN" && user.status === "ACTIVE").length; }
}

export class InMemoryDepartments implements DepartmentRepository {
  constructor(private readonly activeIds: string[], private readonly idsByName: Record<string, string> = { "tài chính": activeIds[0] ?? "" }) {}
  async isActive(id: string): Promise<boolean> { return this.activeIds.includes(id); }
  async findActiveIdByName(name: string): Promise<string | null> { const id = this.idsByName[name.trim().toLocaleLowerCase("vi")]; return id && this.activeIds.includes(id) ? id : null; }
}

export class InMemoryAudits implements AuditRepository {
  readonly entries: AuditEntry[] = [];
  async write(entry: AuditEntry): Promise<void> { this.entries.push(entry); }
}
