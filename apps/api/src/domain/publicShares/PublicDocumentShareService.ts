import crypto from "crypto";
import { ConflictError, ForbiddenError } from "../../common/errors/httpErrors";
import { NotFoundError } from "../../common/errors/AppError";
import type { AuditRepository, UserRecord } from "../auth/types";
import type { DocumentRepository } from "../documents/types";
import type { ProcessingRepository } from "../processing/types";
import type { PublicDocumentShareRepository } from "./types";

export class PublicDocumentShareService {
  constructor(
    private readonly shares: PublicDocumentShareRepository,
    private readonly documents: DocumentRepository,
    private readonly processing: ProcessingRepository,
    private readonly audits?: AuditRepository,
  ) {}

  async status(documentId: string, actor: UserRecord) {
    await this.assertAdminDocument(documentId, actor);
    const share = await this.shares.findActiveByDocumentId(documentId);
    return { active: Boolean(share), created_at: share?.created_at.toISOString() ?? null };
  }

  async create(documentId: string, actor: UserRecord) {
    const document = await this.assertAdminDocument(documentId, actor);
    if (document.status !== "READY") throw new ConflictError("Chỉ tài liệu READY mới có thể phát hành công khai");
    if (await this.shares.findActiveByDocumentId(documentId)) throw new ConflictError("Tài liệu đã có liên kết công khai đang hoạt động");

    const token = crypto.randomBytes(32).toString("base64url");
    const createdAt = new Date();
    const share = await this.shares.createActive(documentId, this.hashToken(token), actor.id, createdAt);
    if (!share) throw new ConflictError("Tài liệu đã có liên kết công khai đang hoạt động");
    await this.audit("DOCUMENT_PUBLIC_SHARE_CREATED", actor.id, documentId);
    return { token, created_at: share.created_at.toISOString() };
  }

  async revoke(documentId: string, actor: UserRecord) {
    await this.assertAdminDocument(documentId, actor);
    if (await this.shares.revokeActive(documentId, actor.id, new Date())) {
      await this.audit("DOCUMENT_PUBLIC_SHARE_REVOKED", actor.id, documentId);
    }
  }

  async read(token: string) {
    const share = await this.shares.findActiveByTokenHash(this.hashToken(token));
    if (!share) throw new NotFoundError("Không tìm thấy tài liệu công khai");
    const document = await this.documents.findById(share.document_id);
    if (!document || document.deleted_at || document.status !== "READY") throw new NotFoundError("Không tìm thấy tài liệu công khai");
    const content = await this.processing.getRawText(document.id);
    if (content === null) throw new NotFoundError("Không tìm thấy nội dung tài liệu công khai");
    return {
      document_code: document.document_code ?? null,
      title: document.title,
      description: document.description ?? null,
      file_type: document.file_type,
      version: document.version ?? null,
      updated_at: document.updated_at.toISOString(),
      content,
    };
  }

  private async assertAdminDocument(documentId: string, actor: UserRecord) {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    const document = await this.documents.findById(documentId);
    if (!document || document.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu");
    return document;
  }

  private hashToken(token: string) {
    return crypto.createHash("sha256").update(token, "utf8").digest("hex");
  }

  private async audit(action: string, actorId: string, documentId: string) {
    await this.audits?.write({ actor_user_id: actorId, action, resource_type: "DOCUMENT", resource_id: documentId, request_id: crypto.randomUUID(), outcome: "SUCCESS", created_at: new Date() });
  }
}
