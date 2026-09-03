import type { Role, UserDto, UserStatus } from "@document-rag/contracts";

export interface UserRecord {
  id: string;
  username: string;
  password_hash: string;
  display_name: string;
  email?: string;
  role: Role;
  department_id?: string;
  status: UserStatus;
  token_version: number;
  created_by?: string;
  last_login_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface UserListFilter {
  page: number;
  limit: number;
  department_id?: string;
  status?: UserStatus;
  query?: string;
}

export interface UserRepository {
  ensureIndexes(): Promise<void>;
  findByLogin(identifier: string): Promise<UserRecord | null>;
  findByUsername(username: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  list(filter: UserListFilter): Promise<{ users: UserRecord[]; total: number }>;
  create(user: Omit<UserRecord, "id">): Promise<UserRecord>;
  update(id: string, values: Partial<UserRecord>): Promise<UserRecord | null>;
  countActiveAdmins(): Promise<number>;
}

export interface AdminAuthProvider {
  resolveLocalUsername(identifier: string): string;
  requiresExternalAuth(identifier: string): boolean;
  authenticate(username: string, password: string): Promise<{ displayName?: string; avatarUrl?: string } | null>;
}

export interface DepartmentRepository {
  isActive(id: string): Promise<boolean>;
}

export interface AuditEntry {
  actor_user_id?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  request_id: string;
  outcome: "SUCCESS" | "FAILURE";
  metadata?: Record<string, string | number | boolean>;
  created_at: Date;
}

export interface AuditRepository {
  write(entry: AuditEntry): Promise<void>;
}

export function toUserDto(user: UserRecord): UserDto {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    email: user.email ?? null,
    role: user.role,
    department_id: user.department_id ?? null,
    status: user.status,
    last_login_at: user.last_login_at?.toISOString() ?? null,
    created_at: user.created_at.toISOString(),
    updated_at: user.updated_at.toISOString(),
  };
}
