import bcrypt from "bcrypt";
import jwt, { JwtPayload } from "jsonwebtoken";
import { createHash, randomUUID } from "crypto";
import { ConflictError, ForbiddenError, UnauthenticatedError } from "../../common/errors/httpErrors";
import { NotFoundError, ValidationError } from "../../common/errors/AppError";
import type { BulkUsersResponse, Role, UserStatus } from "@document-rag/contracts";
import { SESSION_IDLE_TIMEOUT_MS } from "@document-rag/contracts";
import { toUserDto } from "./types";
import type { AdminAuthProvider, AuditRepository, DepartmentRepository, ExternalAccountProfile, ExternalCccdUpdate, ExternalProfileUpdate, UserListFilter, UserRecord, UserRepository } from "./types";

export interface AuthConfig { jwtSecret: string; jwtTtl: string; jwtTtlSeconds: number; bcryptRounds: number; defaultUserDepartmentName?: string }
export interface CreateUserInput { username: string; password: string; display_name: string; email?: string; role: Role; department_id?: string }
export interface UpdateUserInput { display_name?: string; email?: string | null; role?: Role; department_id?: string | null; password?: string }

export class AuthService {
  private readonly dummyHash: string;
  private readonly externalSessions = new Map<string, { accessToken: string; profile: ExternalAccountProfile; expiresAt: number }>();
  private readonly sessionActivity = new Map<string, number>();
  constructor(private readonly users: UserRepository, private readonly departments: DepartmentRepository, private readonly audits: AuditRepository, private readonly config: AuthConfig, private readonly adminAuthProvider?: AdminAuthProvider) {
    this.dummyHash = bcrypt.hashSync("timing-only-password", config.bcryptRounds);
  }

  async login(username: string, password: string, requestId: string): Promise<{ token: string; expiresIn: number; user: UserRecord; externalProfile?: ExternalAccountProfile }> {
    const normalized = username.trim().toLowerCase();
    const resolvedLocalUsername = this.adminAuthProvider?.resolveLocalUsername(normalized);
    const localUsername = resolvedLocalUsername ?? normalized;
    let user = await this.users.findByLogin(localUsername);
    const localPasswordMatches = await bcrypt.compare(password, user?.password_hash ?? this.dummyHash);
    let passwordMatches = Boolean(user && localPasswordMatches);
    let externalProfile: ExternalAccountProfile | undefined;
    const mayUseExternalAuth = Boolean(this.adminAuthProvider && (user || this.adminAuthProvider.requiresExternalAuth(normalized)));
    if (!passwordMatches && mayUseExternalAuth) {
      const authenticated = await this.adminAuthProvider!.authenticate(normalized, password);
      passwordMatches = authenticated !== null;
      externalProfile = authenticated ?? undefined;
      if (!user && externalProfile) user = await this.provisionExternalAccount(normalized, localUsername, externalProfile);
    }
    if (!user || !passwordMatches) {
      await this.audits.write({ action: "LOGIN_FAILED", resource_type: "USER", resource_id: user?.id, request_id: requestId, outcome: "FAILURE", metadata: { username: normalized }, created_at: new Date() });
      throw new UnauthenticatedError("Invalid username or password");
    }
    const now = new Date();
    if (!externalProfile && user.status !== "ACTIVE") {
      await this.audits.write({ action: "LOGIN_FAILED", resource_type: "USER", resource_id: user.id, request_id: requestId, outcome: "FAILURE", metadata: { username: normalized }, created_at: now });
      throw new UnauthenticatedError("Invalid username or password");
    }
    const updated = await this.users.update(user.id, {
      last_login_at: now,
      updated_at: now,
      ...(externalProfile ? {
        auth_source: "NKS" as const,
        status: "ACTIVE" as const,
        account_sync_status: "SYNCED" as const,
        last_synced_at: now,
        ...(externalProfile.displayName ? { display_name: externalProfile.displayName } : {}),
        ...(externalProfile.email ? { email: externalProfile.email } : {}),
        ...(externalProfile.avatarUrl ? { avatar_url: externalProfile.avatarUrl } : {}),
        ...(user.status !== "ACTIVE" ? { token_version: user.token_version + 1 } : {}),
      } : {}),
    });
    const current = updated ?? { ...user, last_login_at: now, updated_at: now };
    if (externalProfile?.accessToken) {
      const { accessToken, ...safeProfile } = externalProfile;
      this.externalSessions.set(current.id, { accessToken, profile: safeProfile, expiresAt: now.getTime() + this.config.jwtTtlSeconds * 1000 });
      externalProfile = safeProfile;
    }
    const sessionId = randomUUID();
    const token = jwt.sign({ role: current.role, token_version: current.token_version, idle_session: true, ...(current.department_id ? { department_id: current.department_id } : {}) }, this.config.jwtSecret, { subject: current.id, expiresIn: this.config.jwtTtl as jwt.SignOptions["expiresIn"], jwtid: sessionId });
    await this.audits.write({ actor_user_id: current.id, action: "LOGIN_SUCCESS", resource_type: "USER", resource_id: current.id, request_id: requestId, outcome: "SUCCESS", created_at: now });
    const issuedAt = Date.now();
    this.sessionActivity.set(sessionId, issuedAt);
    const absoluteDeadline = issuedAt + this.config.jwtTtlSeconds * 1000;
    const prune = () => {
      const remaining = Math.min(absoluteDeadline, (this.sessionActivity.get(sessionId) ?? 0) + SESSION_IDLE_TIMEOUT_MS) - Date.now();
      if (remaining <= 0) this.sessionActivity.delete(sessionId);
      else setTimeout(prune, remaining).unref();
    };
    prune();
    return { token, expiresIn: this.config.jwtTtlSeconds, user: current, externalProfile };
  }

  async authenticate(token: string, activityAgeMs?: number): Promise<UserRecord> {
    let claims: JwtPayload;
    try { const decoded = jwt.verify(token, this.config.jwtSecret); if (typeof decoded === "string") throw new Error("invalid claims"); claims = decoded; }
    catch { throw new UnauthenticatedError(); }
    if (!claims.sub || typeof claims.token_version !== "number") throw new UnauthenticatedError();
    const user = await this.users.findById(claims.sub);
    if (!user || user.status !== "ACTIVE" || user.token_version !== claims.token_version) throw new UnauthenticatedError();
    if (claims.idle_session === true) {
      const now = Date.now();
      const lastActivity = claims.jti ? this.sessionActivity.get(claims.jti) : undefined;
      if (!claims.jti || lastActivity === undefined || now - lastActivity >= SESSION_IDLE_TIMEOUT_MS) throw new UnauthenticatedError();
      if (activityAgeMs !== undefined) this.sessionActivity.set(claims.jti, Math.max(lastActivity, now - activityAgeMs));
    }
    return user;
  }

  requireAdmin(user: UserRecord): void { if (user.role !== "ADMIN") throw new ForbiddenError(); }
  findUser(id: string): Promise<UserRecord | null> { return this.users.findById(id); }
  listUsers(filter: UserListFilter) { return this.users.list(filter); }

  async getNksProfile(user: UserRecord): Promise<ExternalAccountProfile> {
    const session = this.requireExternalSession(user);
    try {
      const profile = await this.adminAuthProvider!.getProfile!(session.accessToken);
      await this.syncExternalProfile(user, profile);
      this.externalSessions.set(user.id, { ...session, profile });
      return profile;
    } catch (error) {
      await this.users.update(user.id, { account_sync_status: "FAILED", updated_at: new Date() });
      throw error;
    }
  }

  async updateNksProfile(user: UserRecord, input: ExternalProfileUpdate, requestId: string): Promise<ExternalAccountProfile> {
    const session = this.requireExternalSession(user);
    const profile = await this.adminAuthProvider!.updateProfile!(session.accessToken, input);
    await this.syncExternalProfile(user, profile);
    this.externalSessions.set(user.id, { ...session, profile });
    await this.writeProfileAudit(user.id, "NKS_PROFILE_UPDATED", requestId);
    return profile;
  }

  async updateNksPassword(user: UserRecord, oldPassword: string, password: string, requestId: string): Promise<void> {
    const session = this.requireExternalSession(user);
    await this.adminAuthProvider!.updatePassword!(session.accessToken, oldPassword, password);
    this.externalSessions.delete(user.id);
    await this.users.update(user.id, { token_version: user.token_version + 1, updated_at: new Date() });
    await this.writeProfileAudit(user.id, "NKS_PASSWORD_UPDATED", requestId);
  }

  async updateNksAvatar(user: UserRecord, avatar: string, requestId: string): Promise<ExternalAccountProfile> {
    const session = this.requireExternalSession(user);
    const profile = await this.adminAuthProvider!.updateAvatar!(session.accessToken, avatar);
    await this.syncExternalProfile(user, profile);
    this.externalSessions.set(user.id, { ...session, profile });
    await this.writeProfileAudit(user.id, "NKS_AVATAR_UPDATED", requestId);
    return profile;
  }

  async updateNksCccd(user: UserRecord, input: ExternalCccdUpdate, requestId: string): Promise<ExternalAccountProfile> {
    const session = this.requireExternalSession(user);
    const profile = await this.adminAuthProvider!.updateCccd!(session.accessToken, input);
    this.externalSessions.set(user.id, { ...session, profile });
    await this.writeProfileAudit(user.id, "NKS_CCCD_UPDATED", requestId);
    return profile;
  }

  async createUser(input: CreateUserInput, actor: UserRecord, requestId: string): Promise<UserRecord> {
    const created = await this.insertLocalUser(input, actor);
    await this.auditUserCreated(created.id, actor.id, requestId);
    return created;
  }

  private async insertLocalUser(input: CreateUserInput, actor: UserRecord, beforeWrite?: () => Promise<void>): Promise<UserRecord> {
    await this.validateDepartment(input.role, input.department_id);
    if (await this.users.findByUsername(input.username)) throw new ConflictError("Tên đăng nhập đã tồn tại");
    const now = new Date();
    const { password, ...safeInput } = input;
    const password_hash = await bcrypt.hash(password, this.config.bcryptRounds);
    await beforeWrite?.();
    return this.users.create({ ...safeInput, password_hash, status: "ACTIVE", auth_source: "LOCAL", token_version: 0, created_by: actor.id, created_at: now, updated_at: now });
  }

  private auditUserCreated(id: string, actorId: string, requestId: string) {
    return this.audits.write({ actor_user_id: actorId, action: "USER_CREATED", resource_type: "USER", resource_id: id, request_id: requestId, outcome: "SUCCESS", created_at: new Date() });
  }

  async createUsersBulk(inputs: CreateUserInput[], actor: UserRecord, requestId: string): Promise<BulkUsersResponse["data"]> {
    const tokenVersion = actor.token_version;
    const checkActor = async () => {
      const current = await this.users.findById(actor.id);
      if (!current || current.status !== "ACTIVE" || current.token_version !== tokenVersion) throw new UnauthenticatedError();
      if (current.role !== "ADMIN") throw new ForbiddenError();
    };
    await checkActor();
    const results: BulkUsersResponse["data"]["results"] = [];
    for (const [index, input] of inputs.entries()) {
      await checkActor();
      let created: UserRecord;
      try {
        created = await this.insertLocalUser(input, actor, async () => { await checkActor(); await this.validateDepartment(input.role, input.department_id); });
      } catch (error) {
        if (error instanceof UnauthenticatedError || error instanceof ForbiddenError) throw error;
        const status = error instanceof ConflictError ? "CONFLICT" : error instanceof ValidationError ? "INVALID" : "FAILED";
        results.push({ row: index + 1, status, message: status === "CONFLICT" ? "Tên đăng nhập hoặc email đã tồn tại." : status === "INVALID" ? "Phòng ban phải tồn tại và đang hoạt động; tài khoản User cần có phòng ban." : "Chưa xác nhận được kết quả lưu. Kiểm tra danh sách trước khi thử lại." });
        continue;
      }
      // A completed database write remains a success even if the audit sink is unavailable.
      try { await this.auditUserCreated(created.id, actor.id, requestId); }
      catch { console.error(JSON.stringify({ event: "bulk_user_audit_failed", request_id: requestId, row: index + 1 })); }
      results.push({ row: index + 1, status: "CREATED", user: toUserDto(created) });
    }
    const created_count = results.filter(item => item.status === "CREATED").length;
    await checkActor();
    return { created_count, failed_count: results.length - created_count, results };
  }

  async updateUser(id: string, input: UpdateUserInput, actor: UserRecord, requestId: string): Promise<UserRecord> {
    const existing = await this.users.findById(id); if (!existing) throw new NotFoundError("Không tìm thấy người dùng");
    const role = input.role ?? existing.role;
    const departmentId = input.department_id === undefined ? existing.department_id : input.department_id ?? undefined;
    await this.validateDepartment(role, departmentId);
    if (existing.role === "ADMIN" && input.role === "USER" && existing.status === "ACTIVE" && await this.users.countActiveAdmins() <= 1) throw new ConflictError("The last active admin cannot be demoted");
    const now = new Date();
    const securityChanged = input.password !== undefined || (input.role !== undefined && input.role !== existing.role) || (input.department_id !== undefined && departmentId !== existing.department_id);
    const values: Partial<UserRecord> = { updated_at: now };
    if (input.display_name !== undefined) values.display_name = input.display_name;
    if (input.email !== undefined) values.email = input.email ?? undefined;
    if (input.role !== undefined) values.role = input.role;
    if (input.department_id !== undefined) values.department_id = departmentId;
    if (input.password !== undefined) values.password_hash = await bcrypt.hash(input.password, this.config.bcryptRounds);
    if (securityChanged) values.token_version = existing.token_version + 1;
    const updated = await this.users.update(id, values); if (!updated) throw new NotFoundError("Không tìm thấy người dùng");
    if (securityChanged) await this.audits.write({ actor_user_id: actor.id, action: "USER_SECURITY_UPDATED", resource_type: "USER", resource_id: id, request_id: requestId, outcome: "SUCCESS", created_at: now });
    return updated;
  }

  async changeStatus(id: string, status: UserStatus, actor: UserRecord, requestId: string): Promise<UserRecord> {
    const existing = await this.users.findById(id); if (!existing) throw new NotFoundError("Không tìm thấy người dùng");
    if (existing.auth_source === "NKS") throw new ConflictError("Trạng thái tài khoản NKS do hệ thống nguồn quản lý");
    if (existing.role === "ADMIN" && existing.status === "ACTIVE" && status === "LOCKED" && await this.users.countActiveAdmins() <= 1) throw new ConflictError("The last active admin cannot be locked");
    const now = new Date();
    const updated = await this.users.update(id, { status, token_version: existing.token_version + 1, updated_at: now });
    if (!updated) throw new NotFoundError("Không tìm thấy người dùng");
    await this.audits.write({ actor_user_id: actor.id, action: "USER_STATUS_CHANGED", resource_type: "USER", resource_id: id, request_id: requestId, outcome: "SUCCESS", metadata: { status }, created_at: now });
    return updated;
  }

  private async validateDepartment(role: Role, departmentId?: string): Promise<void> {
    if (role === "USER" && !departmentId) throw new ValidationError("Mã phòng ban là bắt buộc đối với người dùng (USER)");
    if (departmentId && !(await this.departments.isActive(departmentId))) throw new ValidationError("Phòng ban phải tồn tại và đang hoạt động");
  }

  private async provisionExternalAccount(identifier: string, resolvedLocalUsername: string, profile: ExternalAccountProfile): Promise<UserRecord> {
    const existing = await this.users.findByLogin(resolvedLocalUsername);
    if (existing) return existing;
    const role: Role = this.adminAuthProvider?.isAdminIdentifier?.(identifier) ? "ADMIN" : "USER";
    const departmentId = role === "USER"
      ? await this.departments.findActiveIdByName(this.config.defaultUserDepartmentName?.trim() ?? "")
      : null;
    if (role === "USER" && !departmentId) throw new ValidationError("Không tìm thấy phòng ban mặc định đang hoạt động cho người dùng NKS");
    const username = /^[a-z0-9._-]{3,64}$/i.test(resolvedLocalUsername)
      ? resolvedLocalUsername
      : `nks_${createHash("sha256").update(identifier).digest("hex").slice(0, 20)}`;
    const now = new Date();
    try {
      return await this.users.create({
        username,
        ...(identifier.includes("@") ? { email: identifier } : {}),
        password_hash: await bcrypt.hash(randomUUID(), this.config.bcryptRounds),
        display_name: profile.displayName ?? identifier,
        role,
        ...(departmentId ? { department_id: departmentId } : {}),
        status: "ACTIVE",
        auth_source: "NKS",
        token_version: 0,
        created_at: now,
        updated_at: now,
      });
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      const concurrentlyCreated = await this.users.findByLogin(resolvedLocalUsername)
        ?? await this.users.findByLogin(identifier)
        ?? await this.users.findByLogin(username);
      if (!concurrentlyCreated) throw error;
      return concurrentlyCreated;
    }
  }

  private requireExternalSession(user: UserRecord) {
    if (user.auth_source !== "NKS" || !this.adminAuthProvider?.getProfile || !this.adminAuthProvider.updateProfile || !this.adminAuthProvider.updatePassword || !this.adminAuthProvider.updateAvatar || !this.adminAuthProvider.updateCccd) throw new ConflictError("Hồ sơ này không được NKS quản lý");
    const session = this.externalSessions.get(user.id);
    if (!session || session.expiresAt <= Date.now()) { this.externalSessions.delete(user.id); throw new UnauthenticatedError("Vui lòng đăng nhập lại để cập nhật hồ sơ NKS"); }
    return session;
  }

  private async syncExternalProfile(user: UserRecord, profile: ExternalAccountProfile): Promise<void> {
    const now = new Date();
    await this.users.update(user.id, {
      ...(profile.displayName ? { display_name: profile.displayName } : {}),
      ...(profile.email ? { email: profile.email } : {}),
      ...(profile.avatarUrl ? { avatar_url: profile.avatarUrl } : {}),
      account_sync_status: "SYNCED",
      last_synced_at: now,
      updated_at: now,
    });
  }

  private writeProfileAudit(userId: string, action: string, requestId: string) {
    return this.audits.write({ actor_user_id: userId, action, resource_type: "USER", resource_id: userId, request_id: requestId, outcome: "SUCCESS", created_at: new Date() });
  }
}
