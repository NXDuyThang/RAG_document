export type ShareState = "ACTIVE" | "EXPIRED" | "REVOKED" | "DOCUMENT_ARCHIVED" | "APPROVAL_REQUIRED";

export function canRevokePublicShare(state: ShareState): boolean {
  return state === "ACTIVE" || state === "APPROVAL_REQUIRED" || state === "EXPIRED";
}
