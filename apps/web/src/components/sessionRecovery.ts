import { buildLoginUrl, workspaceDestination, type AuthenticatedRole } from "./authNavigation";
export const ACCOUNT_PROFILE_STORAGE_KEY = "account_profile";

export const SESSION_EXPIRING_EVENT = "document-session-expiring";
const noticeKey = "document.session.notice";
const activityKey = "document.session.activity";
const draftKey = "document.qa.draft";
const draftTtlMs = 15 * 60 * 1000;
let redirecting = false;

function readTokenClaims(token: string): { sub?: unknown; role?: unknown; jti?: unknown; exp?: unknown; token_version?: unknown } {
  try {
    return JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) ?? {};
  } catch { return {}; }
}

export function renewedAccessToken(previous: string, candidate: string): boolean {
  const before = readTokenClaims(previous);
  const after = readTokenClaims(candidate);
  return typeof before.sub === "string" && before.sub === after.sub
    && typeof before.jti === "string" && before.jti === after.jti
    && before.token_version === after.token_version
    && typeof before.exp === "number" && typeof after.exp === "number" && after.exp > before.exp;
}

export function tokenOwner(token: string): string | null {
  const { sub } = readTokenClaims(token);
  return typeof sub === "string" && /^[a-f\d]{24}$/i.test(sub) ? sub : null;
}

/** The unverified claim is used for navigation only. The API authenticates every request. */
export function tokenNavigationRole(token: string): AuthenticatedRole | null {
  const { role } = readTokenClaims(token);
  return role === "ADMIN" || role === "USER" ? role : null;
}

export function saveQuestionDraft(storage: Storage, path: string, owner: string | null, question: string, now = Date.now()): void {
  try {
    if (!question.trim()) { storage.removeItem(draftKey); return; }
    storage.setItem(draftKey, JSON.stringify({ path, owner, question, savedAt: now }));
  } catch { /* Disabled/full storage must not prevent asking or signing in. */ }
}

export function restoreQuestionDraft(storage: Storage, path: string, owner: string | null, now = Date.now()): string {
  try {
    const draft = JSON.parse(storage.getItem(draftKey) ?? "null") as { path: string; owner: string | null; question: string; savedAt: number } | null;
    if (!draft) return "";
    if (!Number.isFinite(draft.savedAt) || now - draft.savedAt > draftTtlMs || draft.savedAt > now || typeof draft.question !== "string" || (draft.owner !== null && draft.owner !== owner)) {
      storage.removeItem(draftKey); return "";
    }
    return draft.path === path || (draft.owner === owner && owner !== null && workspaceDestination(draft.path, "ADMIN") === path) ? draft.question : "";
  } catch { return ""; }
}

export function clearQuestionDraft(storage: Storage) { try { storage.removeItem(draftKey); } catch { /* Best effort. */ } }

export function startSessionActivity(storage: Storage, now = Date.now()): number {
  storage.setItem(activityKey, String(now));
  return now;
}

export function readSessionActivity(storage: Storage): number | null {
  const value = storage.getItem(activityKey);
  const timestamp = Number(value);
  return value !== null && Number.isFinite(timestamp) ? timestamp : null;
}

export function clearSessionActivity(storage: Storage): void {
  storage.removeItem(activityKey);
}

export function expireSession(reason: "expired" | "idle" = "expired"): void {
  if (redirecting) return;
  redirecting = true;
  // Synchronous: editors save the latest in-memory draft before the token disappears.
  window.dispatchEvent(new Event(SESSION_EXPIRING_EVENT));
  try {
    sessionStorage.setItem(noticeKey, reason);
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem(ACCOUNT_PROFILE_STORAGE_KEY);
    clearSessionActivity(sessionStorage);
  } catch { /* Navigation still works without storage. */ }
  window.location.replace(buildLoginUrl(window.location));
}

export function takeSessionNotice(storage: Storage): "expired" | "idle" | null {
  try {
    const reason = storage.getItem(noticeKey);
    storage.removeItem(noticeKey);
    return reason === "expired" || reason === "idle" ? reason : null;
  } catch { return null; }
}
