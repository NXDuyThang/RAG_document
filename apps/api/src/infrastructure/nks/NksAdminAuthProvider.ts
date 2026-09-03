import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import type { AdminAuthProvider } from "../../domain/auth/types";

export interface NksAdminAuthProviderConfig {
  loginUrl: string;
  timeoutMs: number;
  primaryIdentifier: string;
  allowedIdentifiers: string[];
  localAdminUsername: string;
}

export class NksAdminAuthProvider implements AdminAuthProvider {
  constructor(private readonly config: NksAdminAuthProviderConfig) {}

  resolveLocalUsername(identifier: string): string {
    const normalized = identifier.trim().toLowerCase();
    return normalized === this.config.primaryIdentifier.trim().toLowerCase()
      ? this.config.localAdminUsername.trim().toLowerCase()
      : normalized;
  }

  requiresExternalAuth(identifier: string): boolean {
    const normalized = identifier.trim().toLowerCase();
    return this.config.allowedIdentifiers.some((allowed) => allowed.trim().toLowerCase() === normalized);
  }

  async authenticate(username: string, password: string): Promise<{ displayName?: string; avatarUrl?: string } | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const body = new FormData();
      body.set("username", username);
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
        try { responseBody = await response.json(); } catch { return null; }
        if (!this.hasAccessToken(responseBody)) return null;
        return this.readProfile(responseBody);
      }
      if ([400, 401, 403].includes(response.status)) return null;
      throw new DependencyUnavailableError("Dịch vụ xác thực NKS đang tạm thời không khả dụng");
    } catch (error) {
      if (error instanceof DependencyUnavailableError) throw error;
      throw new DependencyUnavailableError("Dịch vụ xác thực NKS đang tạm thời không khả dụng");
    } finally {
      clearTimeout(timeout);
    }
  }

  private hasAccessToken(body: unknown): boolean {
    const record = (value: unknown): Record<string, unknown> | undefined => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
    const root = record(body);
    if (!root || root.success === false) return false;
    const data = record(root.data);
    return [root.access_token, data?.access_token].some((value) => typeof value === "string" && value.trim().length > 0);
  }

  private readProfile(body: unknown): { displayName?: string; avatarUrl?: string } {
    const record = (value: unknown): Record<string, unknown> | undefined => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
    const root = record(body);
    const data = record(root?.data);
    const candidates = [record(data?.user), record(data?.profile), data, record(root?.user), record(root?.profile), record(root?.result), root].filter((value): value is Record<string, unknown> => value !== undefined);
    const stringValue = (keys: string[]) => {
      for (const candidate of candidates) for (const key of keys) {
        const value = candidate[key];
        if (typeof value === "string" && value.trim()) return value.trim();
      }
      return undefined;
    };
    const displayName = stringValue(["display_name", "displayName", "full_name", "fullName", "fullname", "name", "user_name", "userName"]);
    const avatarCandidate = stringValue(["avatar_url", "avatarUrl", "avatar", "avatar_path", "photo_url", "photoUrl", "photo", "image_url", "imageUrl"]);
    let avatarUrl: string | undefined;
    if (avatarCandidate) {
      try { const parsed = new URL(avatarCandidate, this.config.loginUrl); if (["http:", "https:"].includes(parsed.protocol)) avatarUrl = parsed.toString(); } catch { avatarUrl = undefined; }
    }
    return { ...(displayName ? { displayName } : {}), ...(avatarUrl ? { avatarUrl } : {}) };
  }
}
