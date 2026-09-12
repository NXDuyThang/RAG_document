export interface LoginBody {
  username: string;
  password: string;
}

export const DEFAULT_LOGIN_PROXY_TIMEOUT_MS = 45_000;
export const DEFAULT_LOCAL_API_BASE_URL = "http://localhost:4000/api/v1";

export function resolveLoginProxyTimeout(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1_000 && parsed <= 60_000
    ? parsed
    : DEFAULT_LOGIN_PROXY_TIMEOUT_MS;
}

export function isLoginBody(value: unknown): value is LoginBody {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => key !== "username" && key !== "password")) return false;
  return typeof record.username === "string"
    && /^[^\s]{3,254}$/.test(record.username.trim())
    && typeof record.password === "string"
    && record.password.length >= 1
    && record.password.length <= 128;
}

export function resolveLoginEndpoint(configuredBase: string | undefined, production: boolean): string | null {
  const normalizedBase = configuredBase?.trim() || (production ? undefined : DEFAULT_LOCAL_API_BASE_URL);
  if (!normalizedBase) return null;

  try {
    const base = new URL(normalizedBase.endsWith("/") ? normalizedBase : `${normalizedBase}/`);
    if (base.protocol !== "https:" && base.protocol !== "http:") return null;
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
    if (production && base.protocol !== "https:" && !isLoopback) return null;
    return new URL("auth/login", base).toString();
  } catch {
    return null;
  }
}
