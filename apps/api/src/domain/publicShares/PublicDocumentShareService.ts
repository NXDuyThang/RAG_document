import crypto from "crypto";
import { AppError, NotFoundError } from "../../common/errors/AppError";
import type { AuditRepository, UserRecord, UserRepository } from "../auth/types";
import { DocumentAccessService } from "../access/DocumentAccessService";
import type { DocumentRepository } from "../documents/types";
import type { ProcessingRepository } from "../processing/types";
import type { StorageService } from "../../infrastructure/storage/StorageService";
import type { RelationRepository } from "../relations/types";
import { readDocumentMedia } from "../processing/DocumentMedia";
import type { PublicDocumentShareRepository } from "./types";
import type { DocumentAudioService } from "../documentAudio/DocumentAudioService";
import type { MasterDataRepository } from "../masterData/types";
import type { PdfRenditionConverter } from "../documents/DocumentPreviewService";

export class PublicDocumentShareService {
  constructor(
    private readonly shares: PublicDocumentShareRepository,
    private readonly documents: DocumentRepository,
    private readonly processing: ProcessingRepository,
    private readonly storage: StorageService,
    private readonly audits?: AuditRepository,
    private readonly access = new DocumentAccessService(),
    private readonly relations?: RelationRepository,
    private readonly users?: UserRepository,
    private readonly audio?: DocumentAudioService,
    private readonly masterData?: MasterDataRepository,
    private readonly previewConverter?: PdfRenditionConverter,
  ) {}

  async status(documentId: string, actor: UserRecord) {
    await this.assertReadableDocument(documentId, actor);
    const share = await this.shares.findActiveByDocumentId(documentId);
    return { active: Boolean(share), can_manage: !share || actor.role === "ADMIN" || share.created_by === actor.id, short_code: share?.short_code ?? null, allow_download: share?.allow_download ?? false, allow_original_view: share?.allow_original_view ?? share?.allow_download ?? false, allow_audio: share?.allow_audio ?? false, allow_audio_download: share?.allow_audio_download ?? false, expires_at: share?.expires_at?.toISOString() ?? null, created_at: share?.created_at.toISOString() ?? null };
  }

  async list(actor: UserRecord) {
    if (actor.status !== "ACTIVE") throw new AppError(403, "FORBIDDEN", "Tài khoản không hoạt động");
    const isAdmin = actor.role === "ADMIN";
    const result = [];
    const shares = await this.shares.listRecent(200, isAdmin ? undefined : actor.id);
    const sharerIds = [...new Set(shares.map((share) => share.created_by))];
    const sharers = new Map<string, UserRecord>();
    if (isAdmin && this.users) {
      await Promise.all(sharerIds.map(async (id) => {
        const user = await this.users!.findById(id);
        if (user) sharers.set(id, user);
      }));
    }
    for (const share of shares) {
      const document = await this.documents.findById(share.document_id);
      if (!isAdmin && (!document || document.deleted_at || !this.access.canReadDocument(actor, document, "CONSUME"))) continue;
      const state = !share.active || share.revoked_at ? "REVOKED" : share.expires_at && share.expires_at.getTime() <= Date.now() ? "EXPIRED" : !document || document.deleted_at || document.status !== "READY" ? "DOCUMENT_ARCHIVED" : "ACTIVE";
      const sharedBy = sharers.get(share.created_by);
      result.push({ id: share.id, document_id: share.document_id, document_title: document?.title ?? "Tài liệu không còn khả dụng", document_code: document?.document_code ?? null, short_code: share.short_code ?? null, state, allow_download: share.allow_download, allow_original_view: share.allow_original_view ?? share.allow_download, allow_audio: share.allow_audio ?? false, allow_audio_download: share.allow_audio_download ?? false, expires_at: share.expires_at?.toISOString() ?? null, created_at: share.created_at.toISOString(), revoked_at: share.revoked_at?.toISOString() ?? null, ...(isAdmin ? { shared_by: sharedBy ? { display_name: sharedBy.display_name, username: sharedBy.username, email: sharedBy.email ?? null } : null } : {}) });
    }
    return result;
  }

  async create(documentId: string, actor: UserRecord, options: { allow_download: boolean; allow_original_view?: boolean; expires_at?: Date; allow_audio?: boolean; allow_audio_download?: boolean }) {
    const document = await this.assertReadableDocument(documentId, actor);
    if (!this.access.canShareDocument(actor, document)) throw new AppError(409, "DOCUMENT_NOT_READY", "Chỉ tài liệu READY mới có thể được chia sẻ");
    const existing = await this.shares.findActiveByDocumentId(documentId);
    if (existing) this.assertCanManageShare(existing, actor);
    if (actor.role !== "ADMIN" && ((options.allow_audio ?? false) !== (existing?.allow_audio ?? false) || (options.allow_audio_download ?? false) !== (existing?.allow_audio_download ?? false))) throw new AppError(403, "FORBIDDEN", "Chỉ người quản lý được thay đổi quyền chia sẻ phiên bản âm thanh");
    if (options.allow_audio_download && !options.allow_audio) throw new AppError(400, "INVALID_SHARE_OPTIONS", "Quyền tải âm thanh yêu cầu quyền nghe");
    if (options.allow_audio && !await this.audio?.sharedAudio(documentId, document.content_revision ?? 0, document.title)) throw new AppError(409, "AUDIO_NOT_READY", "Hãy tạo phiên bản âm thanh hiện tại trước khi chia sẻ");
    if (existing) {
      const updated = await this.shares.updateActive(documentId, options.allow_download, options.expires_at, options.allow_audio ?? false, options.allow_audio_download ?? false, options.allow_original_view ?? options.allow_download);
      if (!updated?.short_code) throw new AppError(409, "LEGACY_SHARE_RECREATE_REQUIRED", "Hãy thu hồi liên kết cũ trước khi tạo liên kết có thể hiển thị lại");
      return this.createdResponse(updated);
    }

    const shortCode = crypto.randomBytes(18).toString("base64url");
    const createdAt = new Date();
    const share = await this.shares.createActive(documentId, this.hashToken(shortCode), shortCode, actor.id, createdAt, options.allow_download, options.expires_at, options.allow_audio ?? false, options.allow_audio_download ?? false, options.allow_original_view ?? options.allow_download);
    if (!share) throw new AppError(409, "SHARE_CONFLICT", "Tài liệu đã có liên kết đang hoạt động");
    await this.audit("DOCUMENT_PUBLIC_SHARE_CREATED", actor.id, documentId);
    return this.createdResponse(share);
  }

  async revoke(documentId: string, actor: UserRecord) {
    await this.assertReadableDocument(documentId, actor);
    const existing = await this.shares.findActiveByDocumentId(documentId);
    if (existing) this.assertCanManageShare(existing, actor);
    if (await this.shares.revokeActive(documentId, actor.id, new Date())) {
      await this.audit("DOCUMENT_PUBLIC_SHARE_REVOKED", actor.id, documentId);
    }
  }

  async read(token: string) {
    const { share, document } = await this.resolve(token);
    const content = await this.processing.getRawText(document.id);
    if (content === null) throw new AppError(404, "DOCUMENT_ARCHIVED", "Tài liệu hiện không còn khả dụng");
    const relations = await this.publicRelations(document.id);
    const structuredDocument = await this.processing.getStructuredDocument(document.id);
    const structured = structuredDocument ? { type: structuredDocument.type, parserVersion: structuredDocument.parserVersion, revision: structuredDocument.revision, pages: structuredDocument.pages } : null;
    return {
      document_code: document.document_code ?? null,
      category_name: (await this.masterData?.findCategoryById(document.category_id))?.name ?? null,
      title: document.title,
      description: document.description ?? null,
      file_type: document.file_type,
      file_size: document.file_size,
      version: document.version ?? null,
      updated_at: document.updated_at.toISOString(),
      ai_summary: document.ai_summary ?? null,
      ai_summary_status: document.ai_summary_status ?? "PENDING",
      ai_summary_updated_at: document.ai_summary_updated_at?.toISOString() ?? null,
      content,
      allow_download: share.allow_download,
      allow_original_view: share.allow_original_view ?? share.allow_download,
      allow_audio: share.allow_audio ?? false,
      allow_audio_download: share.allow_audio_download ?? false,
      audio: share.allow_audio ? await this.audio?.sharedAudio(document.id, document.content_revision ?? 0, document.title) ?? null : null,
      relations,
      structured,
    };
  }

  async download(token: string) {
    const { share, document } = await this.resolve(token);
    if (!share.allow_download) throw new AppError(403, "DOWNLOAD_NOT_ALLOWED", "Liên kết này không cho phép tải xuống");
    const content = await this.storage.read(document.storage_key);
    return { document, content };
  }

  async original(token: string) {
    const { share, document } = await this.resolve(token);
    if (!(share.allow_original_view ?? share.allow_download)) throw new AppError(403, "ORIGINAL_NOT_ALLOWED", "Liên kết này chưa cấp quyền xem bản gốc");
    const source = await this.storage.read(document.storage_key);
    const content = document.file_type === "PDF" ? source : await this.previewConverter?.convert(source, document.file_type);
    if (!content) throw new AppError(503, "DEPENDENCY_UNAVAILABLE", "Bản xem trước tạm thời không khả dụng");
    // Conversion may take time; recheck grants before returning any bytes.
    const current = await this.resolve(token);
    if (!(current.share.allow_original_view ?? current.share.allow_download)) throw new AppError(403, "ORIGINAL_NOT_ALLOWED", "Quyền xem bản gốc đã thay đổi");
    return content;
  }

  async media(token: string, mediaRef: string) {
    const { document } = await this.resolve(token);
    const original = await this.storage.read(document.storage_key);
    const media = await readDocumentMedia(document.file_type, original, mediaRef);
    if (!media) throw new NotFoundError("Không tìm thấy ảnh trong tài liệu");
    return media;
  }

  async audioSection(token: string, audioId: string, index: number, download: boolean) {
    const { share, document } = await this.resolve(token);
    if (!share.allow_audio || (download && !share.allow_audio_download)) throw new AppError(403, "AUDIO_NOT_ALLOWED", "Liên kết này chưa cấp quyền âm thanh");
    if (!this.audio) throw new NotFoundError("Không tìm thấy phiên bản âm thanh");
    return this.audio.sharedSection(document.id, document.content_revision ?? 0, audioId, index, document.title);
  }

  private async resolve(token: string) {
    const share = await this.shares.findByCodeOrTokenHash(token, this.hashToken(token));
    if (!share) throw new AppError(404, "NOT_FOUND", "Liên kết không tồn tại");
    if (!share.active || share.revoked_at) throw new AppError(410, "REVOKED", "Liên kết này không còn khả dụng");
    if (share.expires_at && share.expires_at.getTime() <= Date.now()) throw new AppError(410, "EXPIRED", "Liên kết này đã hết hạn");
    const document = await this.documents.findById(share.document_id);
    if (!document || document.deleted_at || document.status !== "READY") throw new AppError(404, "DOCUMENT_ARCHIVED", "Tài liệu hiện không còn khả dụng");
    return { share, document };
  }

  private async publicRelations(documentId: string) {
    if (!this.relations) return [];
    const output: Array<Record<string, unknown>> = [];
    for (const relation of await this.relations.findOutgoing(documentId)) {
      if (relation.target_url) {
        output.push({ relation_type: relation.relation_type, target_url: relation.target_url, title: "Liên kết bên ngoài", requires_login: false, target_element_id: null });
        continue;
      }
      if (!relation.target_document_id) continue;
      const targetShare = await this.shares.findActiveByDocumentId(relation.target_document_id);
      const targetDocument = targetShare && (!targetShare.expires_at || targetShare.expires_at.getTime() > Date.now()) ? await this.documents.findById(relation.target_document_id) : null;
      if (targetShare?.short_code && targetDocument && !targetDocument.deleted_at && targetDocument.status === "READY") {
        output.push({ relation_type: relation.relation_type, short_code: targetShare.short_code, title: targetDocument.title, document_code: targetDocument.document_code ?? null, summary: targetDocument.description ?? null, file_type: targetDocument.file_type, version: targetDocument.version ?? null, updated_at: targetDocument.updated_at.toISOString(), match_text: relation.note ?? targetDocument.document_code ?? targetDocument.title, requires_login: false, target_element_id: relation.target_element_id ?? null });
      } else {
        output.push({ relation_type: relation.relation_type, title: "Tài liệu liên kết yêu cầu đăng nhập", requires_login: true, target_element_id: null });
      }
    }
    return output;
  }

  private async assertReadableDocument(documentId: string, actor: UserRecord) {
    const document = await this.documents.findById(documentId);
    if (!document || document.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu");
    this.access.assertCanReadDocument(actor, document, "CONSUME");
    return document;
  }

  private assertCanManageShare(share: import("./types").PublicDocumentShareRecord, actor: UserRecord) {
    if (actor.role !== "ADMIN" && share.created_by !== actor.id) throw new AppError(403, "FORBIDDEN", "Liên kết này do tài khoản khác quản lý");
  }

  private createdResponse(share: import("./types").PublicDocumentShareRecord) {
    return { short_code: share.short_code!, allow_download: share.allow_download, allow_original_view: share.allow_original_view ?? share.allow_download, allow_audio: share.allow_audio ?? false, allow_audio_download: share.allow_audio_download ?? false, expires_at: share.expires_at?.toISOString() ?? null, created_at: share.created_at.toISOString() };
  }

  private hashToken(token: string) {
    return crypto.createHash("sha256").update(token, "utf8").digest("hex");
  }

  private async audit(action: string, actorId: string, documentId: string) {
    await this.audits?.write({ actor_user_id: actorId, action, resource_type: "DOCUMENT", resource_id: documentId, request_id: crypto.randomUUID(), outcome: "SUCCESS", created_at: new Date() });
  }
}
