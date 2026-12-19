import crypto from "crypto";
import { AppError, NotFoundError } from "../../common/errors/AppError";
import type { AuditRepository, UserRecord, UserRepository } from "../auth/types";
import { DocumentAccessService } from "../access/DocumentAccessService";
import type { DocumentRecord, DocumentRepository } from "../documents/types";
import type { ProcessingRepository } from "../processing/types";
import type { StorageService } from "../../infrastructure/storage/StorageService";
import type { RelationRepository } from "../relations/types";
import { readDocumentMedia } from "../processing/DocumentMedia";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository, PublicShareApproval } from "./types";
import { publicationFingerprint, publicationGrantKey } from "./publicationPolicy";
import type { DocumentAudioService } from "../documentAudio/DocumentAudioService";
import type { MasterDataRepository } from "../masterData/types";
import type { PdfRenditionConverter } from "../documents/DocumentPreviewService";

const shareChanged = () => new AppError(409, "SHARE_CONFLICT", "Liên kết đã thay đổi hoặc không còn hoạt động; hãy tải lại danh sách");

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
    _previewConverter?: PdfRenditionConverter,
  ) { void _previewConverter; }

  async status(documentId: string, actor: UserRecord) {
    actor = await this.currentAdmin({ ...actor });
    await this.assertReadableDocument(documentId, actor);
    const share = await this.shares.findActiveByDocumentId(documentId);
    const document = await this.assertReadableDocument(documentId, actor);
    const approvalRequired = Boolean(share) && (!await this.isApproved(share!, document) || Boolean(share!.expires_at && share!.expires_at.getTime() <= Date.now()));
    await this.currentAdmin(actor);
    return { active: Boolean(share), share_id: share?.id ?? null, can_manage: true, approval_required: approvalRequired, document_updated_at: document.updated_at.toISOString(), document_access_level: document.access_level, short_code: approvalRequired ? null : share?.short_code ?? null, allow_download: share?.allow_download ?? false, allow_original_view: false, allow_audio: share?.allow_audio ?? false, allow_audio_download: share?.allow_audio_download ?? false, expires_at: share?.expires_at?.toISOString() ?? null, created_at: share?.created_at.toISOString() ?? null };
  }

  async list(actor: UserRecord) {
    actor = await this.currentAdmin({ ...actor });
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
      const state = !share.active || share.revoked_at ? "REVOKED" : share.expires_at && share.expires_at.getTime() <= Date.now() ? "EXPIRED" : !document || document.deleted_at || document.status !== "READY" ? "DOCUMENT_ARCHIVED" : !await this.isApproved(share, document) ? "APPROVAL_REQUIRED" : "ACTIVE";
      const sharedBy = sharers.get(share.created_by);
      result.push({ id: share.id, document_id: share.document_id, document_title: document?.title ?? "Tài liệu không còn khả dụng", document_code: document?.document_code ?? null, short_code: state === "ACTIVE" ? share.short_code ?? null : null, state, allow_download: share.allow_download, allow_original_view: false, allow_audio: share.allow_audio ?? false, allow_audio_download: share.allow_audio_download ?? false, expires_at: share.expires_at?.toISOString() ?? null, created_at: share.created_at.toISOString(), revoked_at: share.revoked_at?.toISOString() ?? null, ...(isAdmin ? { shared_by: sharedBy ? { display_name: sharedBy.display_name, username: sharedBy.username, email: sharedBy.email ?? null } : null } : {}) });
    }
    await this.currentAdmin(actor);
    return result;
  }

  async create(documentId: string, actor: UserRecord, options: { allow_download: boolean; approve_publication?: boolean; expected_updated_at?: string; expected_share_id?: string; allow_original_view?: boolean; expires_at?: Date; allow_audio?: boolean; allow_audio_download?: boolean }) {
    actor = await this.currentAdmin({ ...actor });
    if (options.approve_publication !== true) throw new AppError(400, "PUBLICATION_APPROVAL_REQUIRED", "Admin cần xác nhận cho phép công khai tài liệu ra bên ngoài");
    const document = await this.assertReadableDocument(documentId, actor);
    if (document.updated_at.toISOString() !== options.expected_updated_at) throw new AppError(409, "SOURCE_CHANGED", "Tài liệu đã thay đổi; hãy kiểm tra và xác nhận chia sẻ lại");
    if (!this.access.canShareDocument(actor, document)) throw new AppError(409, "DOCUMENT_NOT_READY", "Chỉ tài liệu READY mới có thể được chia sẻ");
    let existing = await this.shares.findActiveByDocumentId(documentId);
    if (options.expected_share_id && existing?.id !== options.expected_share_id.toLowerCase()) throw shareChanged();
    if (existing) this.assertCanManageShare(existing, actor);
    if (options.allow_audio_download && !options.allow_audio) throw new AppError(400, "INVALID_SHARE_OPTIONS", "Quyền tải âm thanh yêu cầu quyền nghe");
    if (options.allow_audio && !await this.audio?.sharedAudio(documentId, document.content_revision ?? 0, document.title)) throw new AppError(409, "AUDIO_NOT_READY", "Hãy tạo phiên bản âm thanh hiện tại trước khi chia sẻ");
    const current = await this.assertReadableDocument(documentId, await this.currentAdmin(actor));
    if (publicationFingerprint(current) !== publicationFingerprint(document) || current.status !== "READY") throw new AppError(409, "SOURCE_CHANGED", "Tài liệu đã thay đổi; hãy mở lại để duyệt chia sẻ");
    if (existing && (!await this.isApproved(existing, current) || Boolean(existing.expires_at && existing.expires_at.getTime() <= Date.now()) || !existing.short_code)) {
      if (options.expected_share_id) throw shareChanged();
      if (!await this.shares.revokeActive(documentId, actor.id, new Date(), existing.id)) throw new AppError(409, "SHARE_CONFLICT", "Liên kết đã thay đổi; hãy tải lại");
      await this.audit("DOCUMENT_PUBLIC_SHARE_REVOKED", actor.id, documentId);
      existing = null;
    }
    actor = await this.currentAdmin(actor);
    const publication: PublicShareApproval = { policy_version: 1, approved_by: actor.id, approved_at: new Date(), approver_token_version: actor.token_version, document_fingerprint: publicationFingerprint(current) };
    if (existing) {
      const updated = await this.shares.updateActive(documentId, options.allow_download, options.expires_at, options.allow_audio ?? false, options.allow_audio_download ?? false, false, publication, existing.id);
      if (!updated) throw shareChanged();
      await this.currentAdmin(actor);
      if (publicationFingerprint(await this.assertReadableDocument(documentId, actor)) !== publication.document_fingerprint) throw new AppError(409, "SOURCE_CHANGED", "Tài liệu đã thay đổi; cần duyệt lại");
      await this.audit("DOCUMENT_PUBLIC_SHARE_UPDATED", actor.id, documentId);
      return this.createdResponse(updated);
    }

    const shortCode = crypto.randomBytes(18).toString("base64url");
    const createdAt = new Date();
    const share = await this.shares.createActive(documentId, this.hashToken(shortCode), shortCode, actor.id, createdAt, options.allow_download, options.expires_at, options.allow_audio ?? false, options.allow_audio_download ?? false, false, publication);
    if (!share) throw new AppError(409, "SHARE_CONFLICT", "Tài liệu đã có liên kết đang hoạt động");
    await this.audit("DOCUMENT_PUBLIC_SHARE_CREATED", actor.id, documentId);
    await this.currentAdmin(actor);
    if (publicationFingerprint(await this.assertReadableDocument(documentId, actor)) !== publication.document_fingerprint) throw new AppError(409, "SOURCE_CHANGED", "Tài liệu đã thay đổi; cần duyệt lại");
    return this.createdResponse(share);
  }

  async revoke(documentId: string, actor: UserRecord) {
    actor = await this.currentAdmin({ ...actor });
    await this.assertReadableDocument(documentId, actor);
    const existing = await this.shares.findActiveByDocumentId(documentId);
    if (existing) this.assertCanManageShare(existing, actor);
    await this.currentAdmin(actor);
    if (!existing) return;
    if (await this.shares.revokeActive(documentId, actor.id, new Date(), existing.id)) {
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
    const result = {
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
      allow_original_view: false,
      allow_audio: share.allow_audio ?? false,
      allow_audio_download: share.allow_audio_download ?? false,
      audio: share.allow_audio ? await this.audio?.sharedAudio(document.id, document.content_revision ?? 0, document.title) ?? null : null,
      relations,
      structured,
    };
    await this.recheck(token, share);
    return result;
  }

  async download(token: string) {
    const { share, document } = await this.resolve(token);
    if (!share.allow_download) throw new AppError(403, "DOWNLOAD_NOT_ALLOWED", "Liên kết này không cho phép tải xuống");
    const content = await this.storage.read(document.storage_key);
    const current = await this.recheck(token, share);
    if (!current.share.allow_download) throw new AppError(403, "DOWNLOAD_NOT_ALLOWED", "Liên kết không cho phép tải xuống");
    return { document, content };
  }

  async original(token: string): Promise<Buffer> {
    await this.resolve(token);
    throw new AppError(403, "ORIGINAL_NOT_ALLOWED", "Chức năng xem bản gốc của tài liệu chia sẻ đã tắt");
  }

  async media(token: string, mediaRef: string) {
    const { document, share } = await this.resolve(token);
    const original = await this.storage.read(document.storage_key);
    const media = await readDocumentMedia(document.file_type, original, mediaRef);
    if (!media) throw new NotFoundError("Không tìm thấy ảnh trong tài liệu");
    await this.recheck(token, share);
    return media;
  }

  async audioSection(token: string, audioId: string, index: number, download: boolean) {
    const { share, document } = await this.resolve(token);
    if (!share.allow_audio || (download && !share.allow_audio_download)) throw new AppError(403, "AUDIO_NOT_ALLOWED", "Liên kết này chưa cấp quyền âm thanh");
    if (!this.audio) throw new NotFoundError("Không tìm thấy phiên bản âm thanh");
    const section = await this.audio.sharedSection(document.id, document.content_revision ?? 0, audioId, index, document.title);
    const current = await this.recheck(token, share);
    if (!current.share.allow_audio || (download && !current.share.allow_audio_download)) throw new AppError(403, "AUDIO_NOT_ALLOWED", "Liên kết chưa cấp quyền âm thanh");
    return section;
  }

  private async resolve(token: string) {
    const share = await this.shares.findByCodeOrTokenHash(token, this.hashToken(token));
    if (!share) throw new AppError(404, "NOT_FOUND", "Liên kết không tồn tại");
    if (!share.active || share.revoked_at) throw new AppError(410, "REVOKED", "Liên kết này không còn khả dụng");
    if (share.expires_at && share.expires_at.getTime() <= Date.now()) throw new AppError(410, "EXPIRED", "Liên kết này đã hết hạn");
    const document = await this.documents.findById(share.document_id);
    if (!document || document.deleted_at || document.status !== "READY") throw new AppError(404, "DOCUMENT_ARCHIVED", "Tài liệu hiện không còn khả dụng");
    if (!await this.isApproved(share, document)) throw new AppError(410, "SHARE_APPROVAL_REQUIRED", "Liên kết không còn khả dụng. Tài liệu cần được Admin duyệt chia sẻ lại.");
    return { share: { ...share, publication: share.publication ? { ...share.publication } : undefined }, document: { ...document } };
  }

  private async currentAdmin(actor: UserRecord) {
    if (actor.role !== "ADMIN" || actor.status !== "ACTIVE") throw new AppError(403, "FORBIDDEN", "Chỉ Admin được quản lý chia sẻ ra bên ngoài");
    const current = await this.users?.findById(actor.id);
    if (!current || current.status !== "ACTIVE" || current.role !== "ADMIN" || current.token_version !== actor.token_version) throw new AppError(403, "FORBIDDEN", "Quyền quản trị đã thay đổi");
    return { ...current };
  }
  private async isApproved(share: PublicDocumentShareRecord, document: DocumentRecord) {
    const approval = share.publication;
    if (!approval || approval.policy_version !== 1 || !(approval.approved_at instanceof Date) || !Number.isFinite(approval.approved_at.getTime()) || !Number.isSafeInteger(approval.approver_token_version) || approval.document_fingerprint !== publicationFingerprint(document)) return false;
    const approver = await this.users?.findById(approval.approved_by);
    return Boolean(approver && approver.status === "ACTIVE" && approver.role === "ADMIN" && approver.token_version === approval.approver_token_version);
  }
  private async recheck(token: string, previous: PublicDocumentShareRecord) {
    const current = await this.resolve(token);
    if (publicationGrantKey(current.share) !== publicationGrantKey(previous)) throw new AppError(410, "SHARE_CHANGED", "Liên kết đã thay đổi. Hãy mở lại trang chia sẻ.");
    return current;
  }
  async findValidShares(documentIds: string[]) {
    const records = await this.shares.findActiveByDocumentIds(documentIds), valid: PublicDocumentShareRecord[] = [];
    for (const share of records) {
      if (!share.active || !documentIds.includes(share.document_id)) continue;
      const document = await this.documents.findById(share.document_id);
      if (document && !document.deleted_at && document.status === "READY" && !share.revoked_at && (!share.expires_at || share.expires_at.getTime() > Date.now()) && await this.isApproved(share, document)) valid.push(share);
    }
    return valid;
  }

  private async publicRelations(documentId: string) {
    if (!this.relations) return [];
    const output: Array<Record<string, unknown>> = [];
    const checks: { index: number; share: PublicDocumentShareRecord; document: DocumentRecord }[] = [];
    for (const relation of await this.relations.findOutgoing(documentId)) {
      if (relation.target_url) {
        output.push({ relation_type: relation.relation_type, target_url: relation.target_url, title: "Liên kết bên ngoài", requires_login: false, target_element_id: null });
        continue;
      }
      if (!relation.target_document_id) continue;
      const targetShare = await this.shares.findActiveByDocumentId(relation.target_document_id);
      const targetDocument = targetShare && (!targetShare.expires_at || targetShare.expires_at.getTime() > Date.now()) ? await this.documents.findById(relation.target_document_id) : null;
      if (targetShare?.short_code && targetDocument && !targetDocument.deleted_at && targetDocument.status === "READY" && await this.isApproved(targetShare, targetDocument)) {
        checks.push({ index: output.length, share: { ...targetShare }, document: { ...targetDocument } });
        output.push({ relation_type: relation.relation_type, short_code: targetShare.short_code, title: targetDocument.title, document_code: targetDocument.document_code ?? null, summary: targetDocument.description ?? null, file_type: targetDocument.file_type, version: targetDocument.version ?? null, updated_at: targetDocument.updated_at.toISOString(), match_text: relation.note ?? targetDocument.document_code ?? targetDocument.title, requires_login: false, target_element_id: relation.target_element_id ?? null });
      } else {
        output.push({ relation_type: relation.relation_type, title: "Tài liệu liên kết yêu cầu đăng nhập", requires_login: true, target_element_id: null });
      }
    }
    for (const check of checks) {
      const share = await this.shares.findActiveByDocumentId(check.document.id), document = await this.documents.findById(check.document.id);
      if (!share || share.revoked_at || (share.expires_at && share.expires_at.getTime() <= Date.now()) || !document || document.deleted_at || document.status !== "READY" || publicationGrantKey(share) !== publicationGrantKey(check.share) || !await this.isApproved(share, document)) output[check.index] = { relation_type: output[check.index]!.relation_type, title: "Tài liệu liên kết yêu cầu đăng nhập", requires_login: true, target_element_id: null };
    }
    return output;
  }

  private async assertReadableDocument(documentId: string, actor: UserRecord) {
    const document = await this.documents.findById(documentId);
    if (!document || document.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu");
    this.access.assertCanReadDocument(actor, document, "CONSUME");
    return { ...document };
  }

  private assertCanManageShare(share: import("./types").PublicDocumentShareRecord, actor: UserRecord) {
    void share;
    if (actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Chỉ Admin được quản lý chia sẻ ra bên ngoài");
  }

  private createdResponse(share: import("./types").PublicDocumentShareRecord) {
    return { short_code: share.short_code!, allow_download: share.allow_download, allow_original_view: false, allow_audio: share.allow_audio ?? false, allow_audio_download: share.allow_audio_download ?? false, expires_at: share.expires_at?.toISOString() ?? null, created_at: share.created_at.toISOString() };
  }

  private hashToken(token: string) {
    return crypto.createHash("sha256").update(token, "utf8").digest("hex");
  }

  private async audit(action: string, actorId: string, documentId: string) {
    await this.audits?.write({ actor_user_id: actorId, action, resource_type: "DOCUMENT", resource_id: documentId, request_id: crypto.randomUUID(), outcome: "SUCCESS", created_at: new Date() });
  }
}
