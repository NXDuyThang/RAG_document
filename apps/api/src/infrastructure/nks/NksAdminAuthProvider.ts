import { DependencyUnavailableError, UnauthenticatedError } from "../../common/errors/httpErrors";
import { ValidationError } from "../../common/errors/AppError";
import type { AdminAuthProvider, ExternalAccountProfile, ExternalCccdUpdate, ExternalProfileUpdate } from "../../domain/auth/types";

export interface NksAdminAuthProviderConfig {
  loginUrl: string;
  profileUrl: string;
  updateProfileUrl: string;
  updatePasswordUrl: string;
  updateAvatarUrl: string;
  updateCccdUrl: string;
  mediaBaseUrl: string;
  timeoutMs: number;
  uploadTimeoutMs: number;
  primaryIdentifier: string;
  allowedIdentifiers: string[];
  localAdminUsername: string;
}

export class NksAdminAuthProvider implements AdminAuthProvider {
  constructor(
    private readonly config: NksAdminAuthProviderConfig,
    private readonly log: (event: Record<string, unknown>) => void = () => undefined,
  ) {}

  resolveLocalUsername(identifier: string): string {
    const normalized = identifier.trim().toLowerCase();
    return normalized === this.config.primaryIdentifier.trim().toLowerCase()
      ? this.config.localAdminUsername.trim().toLowerCase()
      : normalized;
  }

  requiresExternalAuth(identifier: string): boolean {
    return identifier.trim().length > 0;
  }

  isAdminIdentifier(identifier: string): boolean {
    const normalized = identifier.trim().toLowerCase();
    return normalized === this.config.localAdminUsername.trim().toLowerCase()
      || this.config.allowedIdentifiers.some((allowed) => allowed.trim().toLowerCase() === normalized);
  }

  async authenticate(username: string, password: string): Promise<ExternalAccountProfile | null> {
    const normalizedUsername = username.trim().toLowerCase();
    const upstreamUsername = normalizedUsername === this.config.localAdminUsername.trim().toLowerCase()
      ? this.config.primaryIdentifier.trim().toLowerCase()
      : normalizedUsername;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const body = new FormData();
      body.set("username", upstreamUsername);
      body.set("password", password);
      body.set("fbtoken", "");
      body.set("system", "NKS");
      body.set("device", "Web");
      body.set("ip_address", "");
      body.set("location", "");
      const response = await fetch(this.config.loginUrl, {
        method: "POST",
        headers: { accept: "application/json" },
        body,
        signal: controller.signal,
      });
      if (response.ok) {
        let responseBody: unknown;
        try { responseBody = await response.json(); }
        catch {
          this.log({ event: "nks_auth_rejected", stage: "login", reason: "invalid_json", upstream_status: response.status });
          return null;
        }
        const accessToken = this.readAccessToken(responseBody);
        if (!accessToken) {
          this.log({ event: "nks_auth_rejected", stage: "login", reason: "missing_access_token", upstream_status: response.status });
          return null;
        }
        const profileRequestBody = new FormData();
        profileRequestBody.set("access_token", accessToken);
        const profileResponse = await fetch(this.config.profileUrl, {
          method: "POST",
          headers: { accept: "application/json" },
          body: profileRequestBody,
          signal: controller.signal,
        });
        if ([400, 401, 403].includes(profileResponse.status)) {
          this.log({ event: "nks_auth_rejected", stage: "profile", reason: "http_rejected", upstream_status: profileResponse.status });
          return null;
        }
        if (!profileResponse.ok) throw new DependencyUnavailableError("Dịch vụ hồ sơ NKS đang tạm thời không khả dụng");
        let profileBody: unknown;
        try { profileBody = await profileResponse.json(); }
        catch { throw new DependencyUnavailableError("Phản hồi hồ sơ NKS không hợp lệ"); }
        if (this.isRejectedResponse(profileBody)) {
          this.log({ event: "nks_auth_rejected", stage: "profile", reason: "application_rejected", upstream_status: profileResponse.status });
          return null;
        }
        this.log({ event: "nks_auth_succeeded", login_status: response.status, profile_status: profileResponse.status });
        return { ...this.readProfile(profileBody, responseBody), accessToken };
      }
      if ([400, 401, 403].includes(response.status)) {
        this.log({ event: "nks_auth_rejected", stage: "login", reason: "http_rejected", upstream_status: response.status });
        return null;
      }
      throw new DependencyUnavailableError("Dịch vụ xác thực NKS đang tạm thời không khả dụng");
    } catch (error) {
      if (error instanceof DependencyUnavailableError) throw error;
      throw new DependencyUnavailableError("Dịch vụ xác thực NKS đang tạm thời không khả dụng");
    } finally {
      clearTimeout(timeout);
    }
  }

  async getProfile(accessToken: string): Promise<ExternalAccountProfile> {
    const body = await this.post(this.config.profileUrl, { access_token: accessToken });
    if (this.isRejectedResponse(body)) throw new UnauthenticatedError("Phiên NKS đã hết hạn");
    return this.readProfile(body);
  }

  async updateProfile(accessToken: string, input: ExternalProfileUpdate): Promise<ExternalAccountProfile> {
    const gender = input.gender === "male" ? "0" : input.gender === "female" ? "1" : input.gender;
    if (gender !== undefined && gender !== "0" && gender !== "1") throw new ValidationError("Giới tính không hợp lệ");
    await this.acceptUpdate(this.config.updateProfileUrl, { ...input, gender, access_token: accessToken });
    return this.getProfile(accessToken);
  }

  async updatePassword(accessToken: string, oldPassword: string, password: string): Promise<void> {
    await this.acceptUpdate(this.config.updatePasswordUrl, { access_token: accessToken, old_password: oldPassword, password });
  }

  async updateAvatar(accessToken: string, avatar: string): Promise<ExternalAccountProfile> {
    await this.acceptUpdate(this.config.updateAvatarUrl, { access_token: accessToken, avatar }, this.config.uploadTimeoutMs);
    return this.getProfile(accessToken);
  }

  async updateCccd(accessToken: string, input: ExternalCccdUpdate): Promise<ExternalAccountProfile> {
    await this.acceptUpdate(this.config.updateCccdUrl, { ...input, access_token: accessToken }, this.config.uploadTimeoutMs);
    return this.getProfile(accessToken);
  }

  private async acceptUpdate(url: string, data: Record<string, string | undefined>, timeoutMs = this.config.timeoutMs): Promise<void> {
    const body = await this.post(url, data, true, timeoutMs);
    if (this.isRejectedResponse(body)) throw new ValidationError("NKS từ chối cập nhật hồ sơ");
  }

  private async post(url: string, data: Record<string, string | undefined>, allowEmptyResponse = false, timeoutMs = this.config.timeoutMs): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const filtered = Object.fromEntries(Object.entries(data).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
      const requestBody = new FormData();
      for (const [key, value] of Object.entries(filtered)) requestBody.set(key, value);
      const response = await fetch(url, {
        method: "POST",
        headers: { accept: "application/json" },
        body: requestBody,
        signal: controller.signal,
      });
      if (response.status === 204) return { success: true };
      let responseBody: unknown;
      try { responseBody = await response.json(); }
      catch { responseBody = undefined; }
      if ([401, 403].includes(response.status) || this.isTokenError(responseBody)) {
        throw new UnauthenticatedError("Phiên NKS đã hết hạn. Vui lòng đăng nhập lại");
      }
      if (response.status === 413) throw new ValidationError("Ảnh vượt quá giới hạn mà NKS cho phép");
      if ([400, 415, 422].includes(response.status)) throw new ValidationError("NKS từ chối dữ liệu hồ sơ");
      if (!response.ok) throw new DependencyUnavailableError("Dịch vụ tài khoản NKS đang tạm thời không khả dụng");
      if (responseBody !== undefined) return responseBody;
      if (allowEmptyResponse) return { success: true };
      throw new DependencyUnavailableError("Phản hồi NKS không hợp lệ");
    } catch (error) {
      if (error instanceof DependencyUnavailableError || error instanceof ValidationError || error instanceof UnauthenticatedError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new DependencyUnavailableError("NKS phản hồi quá thời gian cho phép. Vui lòng thử lại");
      }
      throw new DependencyUnavailableError("Dịch vụ tài khoản NKS đang tạm thời không khả dụng");
    } finally { clearTimeout(timeout); }
  }

  private readAccessToken(body: unknown): string | undefined {
    const record = (value: unknown): Record<string, unknown> | undefined => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
    const root = record(body);
    if (!root || root.success === false) return undefined;
    const data = record(root.data);
    return [root.access_token, data?.access_token].find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim();
  }

  private isRejectedResponse(body: unknown): boolean {
    if (typeof body !== "object" || body === null || Array.isArray(body)) return true;
    const root = body as Record<string, unknown>;
    return root.success === false || (typeof root.status === "string" && root.status.toLowerCase() === "error");
  }

  private isTokenError(body: unknown): boolean {
    if (typeof body !== "object" || body === null || Array.isArray(body)) return false;
    const root = body as Record<string, unknown>;
    const details = [root.error, root.message]
      .filter((value): value is string => typeof value === "string")
      .join(" ")
      .toLowerCase();
    return details.includes("token") && ["invalid", "not found", "expired", "hết hạn"].some((marker) => details.includes(marker));
  }

  private readProfile(body: unknown, loginBody?: unknown): ExternalAccountProfile {
    const record = (value: unknown): Record<string, unknown> | undefined => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
    const root = record(body);
    const data = record(root?.data);
    const loginRoot = record(loginBody);
    const loginData = record(loginRoot?.data);
    const candidates = [record(root?.["User Info"]), record(data?.["User Info"]), record(data?.user), record(data?.profile), data, record(root?.user), record(root?.profile), record(root?.result), root, record(loginData?.user), record(loginData?.profile), loginData, loginRoot].filter((value): value is Record<string, unknown> => value !== undefined);
    const stringValue = (keys: string[]) => {
      for (const candidate of candidates) for (const key of keys) {
        const value = candidate[key];
        if (typeof value === "string" && value.trim()) return value.trim();
      }
      return undefined;
    };
    const genderValue = candidates.map((candidate) => candidate.gender)
      .find((value) => (typeof value === "string" && value.trim()) || value === 0 || value === 1);
    const displayName = stringValue(["display_name", "displayName", "full_name", "fullName", "fullname", "name", "user_name", "userName"]);
    const firstName = stringValue(["firstname", "first_name"]);
    const lastName = stringValue(["lastname", "last_name"]);
    const avatarUrl = this.resolveMediaUrl(stringValue(["avatar_url", "avatarUrl", "avatar", "avatar_path", "photo_url", "photoUrl", "photo", "image_url", "imageUrl"]));
    const cccdFrontUrl = this.resolveMediaUrl(stringValue(["cccd_front", "cccdFront", "cccd_front_url", "front"]));
    const cccdBackUrl = this.resolveMediaUrl(stringValue(["cccd_back", "cccdBack", "cccd_back_url", "back"]));
    const resolvedName = [firstName, lastName].filter(Boolean).join(" ") || displayName;
    const optional = (property: keyof ExternalAccountProfile, keys: string[]) => {
      const value = stringValue(keys);
      return value ? { [property]: value } : {};
    };
    return {
      ...(resolvedName ? { displayName: resolvedName } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      ...(firstName ? { firstname: firstName } : {}),
      ...(lastName ? { lastname: lastName } : {}),
      ...optional("email", ["email"]),
      ...optional("phone", ["phone", "phone_number"]),
      ...optional("intro", ["intro", "bio"]),
      ...(genderValue !== undefined ? { gender: String(genderValue).trim() } : {}),
      ...optional("dob", ["dob", "date_of_birth"]),
      ...optional("pob", ["pob", "place_of_birth"]),
      ...optional("idNumber", ["id_number", "idNumber", "cccd_number"]),
      ...optional("idDate", ["id_date", "idDate", "cccd_date"]),
      ...optional("idPlace", ["id_place", "idPlace", "cccd_place"]),
      ...(cccdFrontUrl ? { cccdFrontUrl } : {}),
      ...(cccdBackUrl ? { cccdBackUrl } : {}),
    };
  }

  private resolveMediaUrl(value: string | undefined): string | undefined {
    if (!value) return undefined;
    try {
      const parsed = new URL(value, this.config.mediaBaseUrl);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.toString() : undefined;
    } catch { return undefined; }
  }
}
