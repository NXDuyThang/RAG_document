import type { AccessLevel, DocumentStatus } from "@document-rag/contracts";
import { NotFoundError } from "../../common/errors/AppError";
import { ForbiddenError } from "../../common/errors/httpErrors";
import type { UserRecord } from "../auth/types";

export type DocumentAccessContext = "CONSUME" | "MANAGE";
export interface DocumentAccessRecord {
  id: string;
  department_id: string;
  access_level: AccessLevel;
  allowed_department_ids: string[];
  allowed_user_ids: string[];
  status: DocumentStatus;
  deleted_at?: Date;
}
export type DocumentAccessFilter = Record<string, unknown>;
export type IdEncoder = (id: string) => unknown;

export class DocumentAccessService {
  canViewDocument(user: UserRecord, document: DocumentAccessRecord, context: DocumentAccessContext = "CONSUME"): boolean {
    return this.canReadDocument(user, document, context);
  }

  canDownloadDocument(user: UserRecord, document: DocumentAccessRecord): boolean {
    return this.canReadDocument(user, document, user.role === "ADMIN" ? "MANAGE" : "CONSUME");
  }

  canShareDocument(user: UserRecord, document: DocumentAccessRecord): boolean {
    return !document.deleted_at && document.status === "READY" && user.status === "ACTIVE" && user.role === "ADMIN";
  }

  canEditDocument(user: UserRecord, document: DocumentAccessRecord): boolean {
    return !document.deleted_at && user.status === "ACTIVE" && user.role === "ADMIN";
  }

  canReadDocument(user: UserRecord, document: DocumentAccessRecord, context: DocumentAccessContext = "CONSUME"): boolean {
    if (user.status !== "ACTIVE" || document.deleted_at) return false;
    if (context === "MANAGE") return user.role === "ADMIN";
    if (user.role === "ADMIN") return true;
    if (document.status !== "READY") return false;
    if (document.access_level === "PUBLIC") return true;
    if (document.access_level === "DEPARTMENT") return Boolean(user.department_id && user.department_id === document.department_id);
    return document.allowed_user_ids.includes(user.id) || Boolean(user.department_id && document.allowed_department_ids.includes(user.department_id));
  }

  assertCanReadDocument(user: UserRecord, document: DocumentAccessRecord, context: DocumentAccessContext = "CONSUME"): void {
    if (!this.canReadDocument(user, document, context)) throw new NotFoundError("Không tìm thấy tài liệu");
  }

  assertCanManageDocument(user: UserRecord, document: DocumentAccessRecord): void {
    if (document.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu");
    if (user.status !== "ACTIVE" || user.role !== "ADMIN") throw new ForbiddenError();
  }

  assertCanShareDocument(user: UserRecord, document: DocumentAccessRecord): void {
    if (document.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu");
    if (user.status !== "ACTIVE" || user.role !== "ADMIN") throw new ForbiddenError();
    if (document.status !== "READY") throw new ForbiddenError("Chỉ tài liệu READY mới có thể được chia sẻ");
  }

  buildReadableDocumentFilter(user: UserRecord, context: DocumentAccessContext = "CONSUME", encodeId: IdEncoder = (id) => id): DocumentAccessFilter {
    if (user.status !== "ACTIVE" || (context === "MANAGE" && user.role !== "ADMIN")) return { _id: { $exists: false } };
    const notDeleted = { deleted_at: { $exists: false } };
    if (user.role === "ADMIN") return notDeleted;
    const access: DocumentAccessFilter[] = [{ access_level: "PUBLIC" }];
    if (user.department_id) {
      const departmentId = encodeId(user.department_id);
      access.push({ access_level: "DEPARTMENT", department_id: departmentId });
      access.push({ access_level: "RESTRICTED", allowed_department_ids: departmentId });
    }
    access.push({ access_level: "RESTRICTED", allowed_user_ids: encodeId(user.id) });
    return { ...notDeleted, status: "READY", $or: access };
  }

  buildReadableRelationTargetFilter(user: UserRecord, targetIds: string[], encodeId: IdEncoder = (id) => id): DocumentAccessFilter {
    return { $and: [{ _id: { $in: targetIds.map(encodeId) } }, this.buildReadableDocumentFilter(user, "CONSUME", encodeId)] };
  }
}
