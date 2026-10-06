import { canRevokePublicShare } from "../../../web/src/components/shareManagement";

describe("share management actions", () => {
  it("allows revoking an active public share", () => {
    expect(canRevokePublicShare("ACTIVE")).toBe(true);
  });

  it.each(["EXPIRED", "REVOKED", "DOCUMENT_ARCHIVED"] as const)("hides revoke for %s shares", (state) => {
    expect(canRevokePublicShare(state)).toBe(false);
  });
});
