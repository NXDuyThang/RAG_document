import type { AccountProfileDto, AccountSyncStatus, AuthSource, Role, UserDto, UserStatus } from "@document-rag/contracts";

export interface UserRecord {
  id: string;
  username: string;
  password_hash: string;
  display_name: string;
  email?: string;
  role: Role;
  department_id?: string;
  status: UserStatus;
  auth_source?: AuthSource;
  avatar_url?: string;
  account_sync_status?: AccountSyncStatus;
  last_synced_at?: Date;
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
  role?: Role;
  query?: string;
  sort_by: "display_name" | "last_activity_at";
  sort_order: "asc" | "desc";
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
  isAdminIdentifier?(identifier: string): boolean;
  authenticate(username: string, password: string): Promise<ExternalAccountProfile | null>;
  getProfile?(accessToken: string): Promise<ExternalAccountProfile>;
  updateProfile?(accessToken: string, input: ExternalProfileUpdate): Promise<ExternalAccountProfile>;
  updatePassword?(accessToken: string, oldPassword: string, password: string): Promise<void>;
  updateAvatar?(accessToken: string, avatar: string): Promise<ExternalAccountProfile>;
  updateCccd?(accessToken: string, input: ExternalCccdUpdate): Promise<ExternalAccountProfile>;
}

export interface ExternalAccountProfile {
  displayName?: string;
  avatarUrl?: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  phone?: string;
  intro?: string;
  gender?: string;
  dob?: string;
  pob?: string;
  idNumber?: string;
  idDate?: string;
  idPlace?: string;
  cccdFrontUrl?: string;
  cccdBackUrl?: string;
  accessToken?: string;
}

export interface ExternalProfileUpdate {
  firstname?: string; lastname?: string; intro?: string; phone?: string; gender?: string;
  website?: string; dob?: string; pob?: string; id_number?: string; id_date?: string;
  id_place?: string; province?: string; administrative?: string;
}

export interface ExternalCccdUpdate { front: string; back: string; number?: string; date?: string; place?: string }

export interface DepartmentRepository {
  isActive(id: string): Promise<boolean>;
  findActiveIdByName(name: string): Promise<string | null>;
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
  list?(filter: AuditListFilter): Promise<{ entries: (AuditEntry & { id: string; actor_name?: string | null; actor_username?: string | null; resource_name?: string | null; resource_code?: string | null })[]; total: number }>;
  ensureIndexes?(): Promise<void>;
}

export interface AuditListFilter {
  page: number; limit: number; action?: string; outcome?: "SUCCESS" | "FAILURE";
  actor_user_id?: string; resource_type?: string; resource_id?: string;
  actor_query?: string; resource_query?: string;
  from?: string; to?: string;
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
    auth_source: user.auth_source ?? "LOCAL",
    avatar_url: user.avatar_url ?? null,
    account_sync_status: user.auth_source === "NKS" ? (user.account_sync_status ?? "NOT_SYNCED") : "NOT_APPLICABLE",
    last_synced_at: user.last_synced_at?.toISOString() ?? null,
    last_login_at: user.last_login_at?.toISOString() ?? null,
    created_at: user.created_at.toISOString(),
    updated_at: user.updated_at.toISOString(),
  };
}

export function toAccountProfile(profile: ExternalAccountProfile | undefined, user: UserRecord, includeIdentityDocument = false): AccountProfileDto {
  return {
    display_name: profile?.displayName ?? user.display_name,
    avatar_url: profile?.avatarUrl ?? null,
    ...(profile?.firstname ? { firstname: profile.firstname } : {}),
    ...(profile?.lastname ? { lastname: profile.lastname } : {}),
    ...(profile?.email ? { email: profile.email } : {}),
    ...(profile?.phone ? { phone: profile.phone } : {}),
    ...(profile?.intro ? { intro: profile.intro } : {}),
    ...(profile?.gender ? { gender: profile.gender } : {}),
    ...(profile?.dob ? { dob: profile.dob } : {}),
    ...(profile?.pob ? { pob: profile.pob } : {}),
    ...(includeIdentityDocument && profile?.idNumber ? { id_number: profile.idNumber } : {}),
    ...(includeIdentityDocument && profile?.idDate ? { id_date: profile.idDate } : {}),
    ...(includeIdentityDocument && profile?.idPlace ? { id_place: profile.idPlace } : {}),
    ...(includeIdentityDocument && profile?.cccdFrontUrl ? { cccd_front_url: profile.cccdFrontUrl } : {}),
    ...(includeIdentityDocument && profile?.cccdBackUrl ? { cccd_back_url: profile.cccdBackUrl } : {}),
  };
}
