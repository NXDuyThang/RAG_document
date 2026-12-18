import { ObjectId } from "mongodb";
import { DocumentAccessService, type DocumentAccessRecord } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";

const now = new Date();
const departmentA = "64b000000000000000000001";
const departmentB = "64b000000000000000000002";
const userId = "64a000000000000000000002";
const baseUser: UserRecord = { id: userId, username: "user", password_hash: "unused", display_name: "User", role: "USER", department_id: departmentA, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
const baseDocument: DocumentAccessRecord = { id: "64c000000000000000000001", department_id: departmentA, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY" };

describe("DocumentAccessService", () => {
  const service = new DocumentAccessService();
  it.each([
    ["PUBLIC user", baseUser, { ...baseDocument }, true],
    ["DEPARTMENT same", baseUser, { ...baseDocument, access_level: "DEPARTMENT" }, true],
    ["DEPARTMENT other", baseUser, { ...baseDocument, access_level: "DEPARTMENT", department_id: departmentB }, false],
    ["RESTRICTED user", baseUser, { ...baseDocument, access_level: "RESTRICTED", allowed_user_ids: [userId] }, true],
    ["RESTRICTED department", baseUser, { ...baseDocument, access_level: "RESTRICTED", allowed_department_ids: [departmentA] }, true],
    ["RESTRICTED denied", baseUser, { ...baseDocument, access_level: "RESTRICTED" }, false],
    ["not READY", baseUser, { ...baseDocument, status: "PROCESSING" }, false],
    ["soft deleted", baseUser, { ...baseDocument, deleted_at: now }, false],
    ["locked allowlisted user", { ...baseUser, status: "LOCKED" }, { ...baseDocument, access_level: "RESTRICTED", allowed_user_ids: [userId] }, false],
    ["admin pending", { ...baseUser, role: "ADMIN" }, { ...baseDocument, status: "PENDING" }, true],
    ["admin department", { ...baseUser, role: "ADMIN" }, { ...baseDocument, access_level: "DEPARTMENT", department_id: departmentB }, true],
    ["admin restricted", { ...baseUser, role: "ADMIN" }, { ...baseDocument, access_level: "RESTRICTED" }, true],
  ])("evaluates %s", (_name, user, document, expected) => expect(service.canReadDocument(user as UserRecord, document as DocumentAccessRecord)).toBe(expected));

  it("builds the production-compatible MongoDB filter before retrieval", () => {
    const filter = service.buildReadableDocumentFilter(baseUser, "CONSUME", (id) => new ObjectId(id));
    expect(filter).toEqual({ deleted_at: { $exists: false }, status: "READY", $or: [
      { access_level: "PUBLIC" },
      { access_level: "DEPARTMENT", department_id: new ObjectId(departmentA) },
      { access_level: "RESTRICTED", allowed_department_ids: new ObjectId(departmentA) },
      { access_level: "RESTRICTED", allowed_user_ids: new ObjectId(userId) },
    ] });
  });

  it("masks unreadable details and filters relation targets with the same query builder", () => {
    expect(() => service.assertCanReadDocument(baseUser, { ...baseDocument, access_level: "DEPARTMENT", department_id: departmentB })).toThrow(expect.objectContaining({ statusCode: 404 }));
    expect(service.buildReadableRelationTargetFilter(baseUser, [baseDocument.id])).toEqual({ $and: [{ _id: { $in: [baseDocument.id] } }, service.buildReadableDocumentFilter(baseUser)] });
  });

  it("allows only an active ADMIN to use the management context", () => {
    expect(service.canReadDocument({ ...baseUser, role: "ADMIN" }, { ...baseDocument, status: "FAILED" }, "MANAGE")).toBe(true);
    expect(service.canReadDocument(baseUser, baseDocument, "MANAGE")).toBe(false);
    expect(service.buildReadableDocumentFilter(baseUser, "MANAGE")).toEqual({ _id: { $exists: false } });
  });

  it("uses the same rules for view, download, share and edit capabilities", () => {
    expect(service.canViewDocument(baseUser, baseDocument)).toBe(true);
    expect(service.canDownloadDocument(baseUser, baseDocument)).toBe(true);
    expect(service.canShareDocument(baseUser, baseDocument)).toBe(false);
    expect(service.canShareDocument(baseUser, { ...baseDocument, access_level: "RESTRICTED" })).toBe(false);
    expect(service.canEditDocument(baseUser, baseDocument)).toBe(false);
    const admin = { ...baseUser, role: "ADMIN" as const };
    expect(service.canShareDocument(admin, baseDocument)).toBe(true);
    expect(service.canEditDocument(admin, { ...baseDocument, status: "FAILED" })).toBe(true);
  });
});
