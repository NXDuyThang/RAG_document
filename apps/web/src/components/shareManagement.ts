export type ShareState = "ACTIVE" | "EXPIRED" | "REVOKED" | "DOCUMENT_ARCHIVED";

export function canRevokePublicShare(state: ShareState): boolean {
  return state === "ACTIVE";
}
