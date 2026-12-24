import { documentCodePrefix } from "@document-rag/contracts";
import { fileAuthor } from "./fileAuthor";
import { DocumentCodeConflictError, submissionOnlyStatuses, type SubmissionFilters } from "./types";
import pdfParse from "pdf-parse";
import { recoverPdfColumns, type PdfFragment } from "../processing/TableNormalizer";
import { publicationDay, documentPeriod } from "./types";
import crypto from "crypto";
import { INITIAL_DOCUMENT_VERSION } from "@document-rag/contracts";
import fs from "fs";
import fsp from "fs/promises";
import { ConflictError, DependencyUnavailableError, ForbiddenError, PayloadTooLargeError, UnsupportedMediaTypeError } from "../../common/errors/httpErrors";
import { NotFoundError, ValidationError } from "../../common/errors/AppError";
import type { UserRecord, UserRepository } from "../auth/types";
import { DocumentAccessService } from "../access/DocumentAccessService";
import type { AuditRepository, DepartmentRepository } from "../auth/types";
import type { MasterDataRepository } from "../masterData/types";
import type { DocumentBookmarkRepository, DocumentListFilter, DocumentRecord, DocumentRepository, RecentlyOpenedRepository } from "./types";
import type { StorageService } from "../../infrastructure/storage/StorageService";
import type { ProcessingQueue } from "../../infrastructure/queue/ProcessingQueue";
import { readDocumentMedia } from "../processing/DocumentMedia";
import { extractDocxParagraphFormatting, type DocxParagraphFormatting } from "../processing/SourceFormatting";
import type { StructuredDocument } from "../processing/types";
import { currentFileVersion, toFileVersionDto } from "./documentFileVersions";
import { decodePlainText } from "../processing/PlainTextExtractor";
import { compareText, versionText } from "./versionComparison";

export interface DocumentFileInput { buffer?: Buffer; temporary_path?: string; mime_type: string; original_file_name: string }
export interface UploadFileVersionInput extends DocumentFileInput { version: string; expected_updated_at: string }

export interface UploadInput { validity?: DocumentRecord["validity"]; buffer?: Buffer; temporary_path?: string; mime_type: string; original_file_name: string; title: string; document_code?: string; description?: string; category_id: string; department_id: string; access_level: DocumentRecord["access_level"]; allowed_department_ids?: string[]; allowed_user_ids?: string[]; version?: string }
type AccessFilterFactory = (user: UserRecord, context: "CONSUME" | "MANAGE") => Record<string, unknown>;
const mimeToType: Record<string, DocumentRecord["file_type"]> = { "application/pdf": "PDF", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX", "application/msword": "DOC", "application/vnd.ms-excel": "XLS", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX" };
function uploadFileType(input: DocumentFileInput): DocumentRecord["file_type"] | undefined {
  const extension = input.original_file_name.toLowerCase().split(".").at(-1);
  if (["text/plain", "text/markdown", "text/x-markdown", "application/octet-stream"].includes(input.mime_type)) {
    if (extension === "md") return "MD";
    if (extension === "txt" && ["text/plain", "application/octet-stream"].includes(input.mime_type)) return "TXT";
    return undefined;
  }
  return mimeToType[input.mime_type];
}
const storedMime = (type: DocumentRecord["file_type"], mime: string) => type === "TXT" ? "text/plain; charset=utf-8" : type === "MD" ? "text/markdown; charset=utf-8" : mime;
export class DocumentService {
  private authorMetadata?: { key: string; value: Promise<string | null> };
  private readingFormatting?: { key: string; value: Promise<DocxParagraphFormatting[]> };
  private async currentAdmin(actor: UserRecord) {
    const current = this.users ? await this.users.findById(actor.id) : actor;
    if (!current || current.status !== "ACTIVE" || current.token_version !== actor.token_version || current.role !== "ADMIN") throw new ForbiddenError();
    return current;
  }
  private readableVersions(document: DocumentRecord, actor: UserRecord) {
    const archived = (document.file_versions ?? []).filter(({ archived_access }) =>
      actor.role === "ADMIN" || Boolean(archived_access && this.access.canReadDocument(actor, {
        id: document.id, status: "READY", ...archived_access,
      }))
    );
    return [currentFileVersion(document), ...archived.reverse()];
  }
  async fileVersions(id: string, actor: UserRecord) {
    const current = await this.currentUser(actor);
    const document = await this.get(id, current);
    return this.readableVersions(document, current).map((item, index) => toFileVersionDto(item, index === 0));
  }
  private async resolveFileVersions(id: string, revisions: number[], actor: UserRecord) {
    const current = await this.currentUser(actor);
    const files = this.readableVersions(await this.get(id, current), current);
    return revisions.map(revision => {
      const file = files.find(version => version.revision === revision);
      if (!file) throw new NotFoundError("Không tìm thấy phiên bản tài liệu");
      return file;
    });
  }
  private async readVersion(file: ReturnType<typeof currentFileVersion>) {
    let content: Buffer;
    try { content = await this.storage.read(file.storage_key); }
    catch { throw new DependencyUnavailableError("Không thể đọc tệp phiên bản này"); }
    if (crypto.createHash("sha256").update(content).digest("hex") !== file.checksum_sha256) throw new DependencyUnavailableError("Tệp phiên bản không còn toàn vẹn");
    return { file, content };
  }
  private async assertSameFileVersions(id: string, files: ReturnType<typeof currentFileVersion>[], actor: UserRecord) {
    const current = await this.resolveFileVersions(id, files.map(file => file.revision), actor);
    if (current.some((file, index) => file.storage_key !== files[index]?.storage_key)) throw new ConflictError("Phiên bản đã thay đổi; vui lòng tải lại");
  }
  async compareVersions(id: string, from: number, to: number, actor: UserRecord) {
    const [a, b] = await this.resolveFileVersions(id, [from, to], actor);
    const first = await this.readVersion(a!);
    const second = await this.readVersion(b!);
    const changes = compareText(await versionText(first), await versionText(second));
    await this.audit("DOCUMENT_VERSIONS_COMPARED", actor, id);
    await this.assertSameFileVersions(id, [first.file, second.file], actor);
    return { identical: first.file.checksum_sha256 === second.file.checksum_sha256, changes };
  }
  async downloadFileVersion(id: string, revision: number, actor: UserRecord) {
    await this.currentAdmin(actor);
    const [file] = await this.resolveFileVersions(id, [revision], actor);
    const result = await this.readVersion(file!);
    await this.audit("DOCUMENT_VERSION_DOWNLOADED", actor, id);
    await this.currentAdmin(actor);
    await this.assertSameFileVersions(id, [result.file], actor);
    return result;
  }
  async uploadFileVersion(id: string, input: UploadFileVersionInput, actor: UserRecord) {
    actor = { ...actor }; await this.currentAdmin(actor);
    const previous = { ...await this.get(id, actor) };
    if (!this.repo.replaceFileVersion) throw new DependencyUnavailableError("Tải phiên bản mới chưa khả dụng");
    if (!["READY", "FAILED"].includes(previous.status)) throw new ConflictError("Hãy chờ tài liệu xử lý xong trước khi tải phiên bản mới");
    if (previous.updated_at.toISOString() !== input.expected_updated_at) throw new ConflictError("Tài liệu đã thay đổi; vui lòng tải lại trước khi cập nhật");
    const label = input.version.trim();
    if (!label || label.length > 50) throw new ValidationError("Tên phiên bản phải từ 1 đến 50 ký tự");
    if ([currentFileVersion(previous).version, ...(previous.file_versions ?? []).map((item) => item.version ?? (item.revision === 0 ? INITIAL_DOCUMENT_VERSION : undefined))].some((version) => version?.trim().toLocaleLowerCase("vi") === label.toLocaleLowerCase("vi"))) throw new ConflictError("Tên phiên bản đã tồn tại; hãy nhập tên mới");
    const fileType = uploadFileType(input); if (!fileType) throw new UnsupportedMediaTypeError();
    const size = input.buffer?.length ?? (input.temporary_path ? (await fsp.stat(input.temporary_path)).size : 0);
    if (!size) throw new ValidationError("File không được để trống");
    if (size > this.maxUploadBytes) throw new PayloadTooLargeError();
    if (fileType === "XLS") await this.validateLegacySpreadsheet(input.original_file_name, input);
    else await this.validateFileContent(fileType, input.original_file_name, input);
    const checksum = await this.checksum(input);
    if (checksum === previous.checksum_sha256) throw new ConflictError("Tệp này giống phiên bản hiện tại");
    const key = await this.storage.save({ content: input.buffer, temporaryPath: input.temporary_path, mimeType: input.mime_type, originalName: input.original_file_name });
    let committed = false;
    try {
      await this.currentAdmin(actor);
      const uploadedAt = new Date(Math.max(Date.now(), previous.updated_at.getTime() + 1));
      const updated = await this.repo.replaceFileVersion(previous, { version: label, original_file_name: input.original_file_name, storage_key: key,
        file_type: fileType, mime_type: storedMime(fileType, input.mime_type), file_size: size, checksum_sha256: checksum, uploaded_at: uploadedAt, uploaded_by: actor.id });
      if (!updated) throw new ConflictError("Tài liệu đã thay đổi hoặc đang xử lý; vui lòng tải lại");
      committed = true;
      // PENDING is the durable backlog. A queue outage must not undo a committed file.
      try { await this.queue?.enqueue({ documentId: id }); } catch { /* Background sweep will enqueue it. */ }
      await this.audit("DOCUMENT_VERSION_UPLOADED", actor, id);
      return updated;
    } finally { if (!committed) await this.storage.delete(key); }
  }
  async fileMetadata(id: string, actor: UserRecord) {
    const document = await this.assertReadingAccess(id, actor);
    const key = document.storage_key;
    const uploaderId = document.file_uploaded_by ?? document.created_by;
    let author = null;
    if (["PDF", "DOCX", "XLSX"].includes(document.file_type)) {
      if (this.authorMetadata?.key !== key) {
        const value = this.storage.read(key).then(bytes => fileAuthor(document.file_type, bytes));
        const entry = { key, value };
        this.authorMetadata = entry;
        void value.catch(() => { if (this.authorMetadata === entry) this.authorMetadata = undefined; });
      }
      author = await this.authorMetadata.value.catch(() => null);
    }
    const uploader = await this.users?.findById(uploaderId);
    const current = await this.assertReadingAccess(id, actor);
    if (current.storage_key !== key || (current.file_uploaded_by ?? current.created_by) !== uploaderId) throw new ConflictError("Tệp đã thay đổi; hãy tải lại");
    return { author, uploader: uploader?.display_name.trim() || null };
  }
  async assertReadingAccess(id: string, actor: UserRecord): Promise<DocumentRecord> {
    const current = this.users ? await this.users.findById(actor.id) : actor;
    if (!current || current.status !== "ACTIVE" || current.token_version !== actor.token_version) throw new ForbiddenError();
    return this.get(id, current);
  }
  constructor(private readonly repo: DocumentRepository, private readonly storage: StorageService, private readonly master: MasterDataRepository, private readonly departments: DepartmentRepository, private readonly access: DocumentAccessService, private readonly maxUploadBytes = 25 * 1024 * 1024, private readonly audits?: AuditRepository, private readonly queue?: ProcessingQueue, private readonly users?: UserRepository, private readonly accessFilterFactory?: AccessFilterFactory, private readonly recentlyOpened?: RecentlyOpenedRepository, private readonly bookmarks?: DocumentBookmarkRepository, private readonly cleanupAudio?: (documentId: string, actor: UserRecord) => Promise<void | (() => Promise<void>)>) {}
  private async audit(action: string, actor: UserRecord, resourceId: string | undefined, outcome: "SUCCESS" | "FAILURE" = "SUCCESS") { await this.audits?.write({ actor_user_id: actor.id, action, resource_type: "DOCUMENT", resource_id: resourceId, request_id: crypto.randomUUID(), outcome, created_at: new Date() }); }
  async readingDocument(id: string, actor: UserRecord, structured: StructuredDocument): Promise<StructuredDocument> {
    actor = { ...actor };
    const currentActor = async () => {
      const current = this.users ? await this.users.findById(actor.id) : actor;
      if (!current || current.status !== "ACTIVE" || current.token_version !== actor.token_version) throw new ForbiddenError();
      return current;
    };
    const document = await this.get(id, await currentActor());
    if (document.file_type === "PDF" && !structured.revision && !document.content_revision) {
      const fallback = recoverPdfColumns(structured);
      const needed = new Set(fallback.pages.filter(p => p.elements.some(e =>
        e.type === "table" && e.bbox && e.rows?.length && e.rows.every(r => r.length === 1 && r[0]?.includes("\n"))
      )).map(p => p.pageNumber));
      if (!needed.size) return fallback;
      const positions = new Map<number, PdfFragment[]>();
      try {
        const bytes = await this.storage.read(document.storage_key);
        if (crypto.createHash("sha256").update(bytes).digest("hex") === document.checksum_sha256) {
          await pdfParse(bytes, { max: Math.max(...needed), pagerender: async page => {
            if (needed.has(page.pageNumber)) {
              const { items } = await page.getTextContent();
              positions.set(page.pageNumber, items.flatMap((item: { str: string; transform: number[] }) =>
                item.str.trim() ? [{ x: item.transform[4], y: item.transform[5], text: item.str }] : []));
            }
            return "";
          } });
        }
      } catch { positions.clear(); }
      const current = await this.get(id, await currentActor());
      if (current.checksum_sha256 !== document.checksum_sha256 || current.file_revision !== document.file_revision ||
          current.content_revision !== document.content_revision)
        throw new ConflictError("Tài liệu đã thay đổi. Vui lòng tải lại.");
      return positions.size ? recoverPdfColumns(structured, positions) : fallback;
    }
    // Never replace deliberately edited formatting, or require a missing
    // original merely to read already extracted content.
    if (document.file_type !== "DOCX" || (structured.revision ?? 0) > 0) return structured;
    const key = `${document.id}:${document.checksum_sha256}`;
    if (this.readingFormatting?.key !== key) this.readingFormatting = { key, value: this.storage.read(document.storage_key).then(extractDocxParagraphFormatting).catch(() => []) };
    const formats = await this.readingFormatting.value;
    await this.get(id, await currentActor());
    const normalize = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
    const matches = new Map<string, DocxParagraphFormatting[]>();
    for (const format of formats) { const text = normalize(format.text); const queue = matches.get(text) ?? []; queue.push(format); matches.set(text, queue); }
    return { ...structured, pages: structured.pages.map(page => ({ ...page, elements: page.elements.map(element => {
      if (!element.text || !["paragraph", "heading", "list"].includes(element.type)) return element;
      const format = matches.get(normalize(element.text))?.shift();
      return format?.style ? { ...element, style: { ...element.style, ...format.style } } : element;
    }) })) };
  }
  async upload(input: UploadInput, actor: UserRecord): Promise<DocumentRecord> {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    return this.saveUpload(input, { ...actor }, false);
  }
  private async currentUser(actor: UserRecord) {
    const current = this.users ? await this.users.findById(actor.id) : actor;
    if (!current || current.status !== "ACTIVE" || current.token_version !== actor.token_version) throw new ForbiddenError();
    return current;
  }
  async submit(input: UploadInput, actor: UserRecord) {
    actor = { ...await this.currentUser(actor) };
    if (!this.repo.updateSubmission || !this.repo.listSubmissions) throw new DependencyUnavailableError("Gửi tài liệu chưa được bật");
    return this.saveUpload({ ...input, allowed_department_ids: [], allowed_user_ids: input.access_level === "RESTRICTED" ? [actor.id] : [] }, actor, true);
  }
  async submissions(page: number, limit: number, actor: UserRecord, status?: DocumentRecord["status"], filters?: SubmissionFilters) {
    actor = await this.currentUser(actor);
    if (!this.repo.listSubmissions) throw new DependencyUnavailableError("Danh sách tài liệu gửi chưa được bật");
    const readable = this.accessFilterFactory ? this.accessFilterFactory(actor, "CONSUME") : this.access.buildReadableDocumentFilter(actor);
    // Owner may track an approved upload while processing, subject to its final
    // ACL. This is metadata only; content and download still require READY.
    delete readable.status;
    if (actor.role !== "ADMIN" && (filters?.query || filters?.department_id || filters?.sender)) throw new ForbiddenError();
    const result = await this.repo.listSubmissions(actor.role === "ADMIN" ? undefined : actor.id, page, limit, readable, status, actor.role === "ADMIN" ? filters ?? {} : undefined);
    const names: Record<string, string> = {};
    if (actor.role === "ADMIN" && this.users) {
      const ids = [...new Set(result.documents.map(item => item.created_by))];
      await Promise.all(ids.map(async id => {
        const user = await this.users?.findById(id);
        if (user) names[id] = user.display_name;
      }));
      await this.currentAdmin(actor);
    }
    return { ...result, names };
  }
  async submission(id: string, actor: UserRecord) {
    actor = await this.currentUser(actor);
    const document = await this.repo.findById(id);
    if (!document?.submitted_at || document.deleted_at || (actor.role !== "ADMIN" && document.created_by !== actor.id)) throw new NotFoundError("Không tìm thấy tài liệu gửi");
    return document;
  }
  async assertSubmissionReviewer(id: string, actor: UserRecord, key: string) {
    const current = await this.submission(id, await this.currentAdmin(actor));
    if (current.storage_key !== key) throw new ConflictError("Tệp đã thay đổi; hãy tải lại");
  }
  async downloadSubmission(id: string, actor: UserRecord) {
    const document = await this.submission(id, actor);
    // Submission ownership must not bypass the approved document's current ACL/version.
    if (document.review_decision === "APPROVED" && actor.role !== "ADMIN") await this.get(id, await this.currentUser(actor));
    const content = await this.storage.read(document.storage_key);
    const current = await this.submission(id, actor);
    if (current.review_decision === "APPROVED" && actor.role !== "ADMIN") await this.get(id, await this.currentUser(actor));
    if (current.checksum_sha256 !== document.checksum_sha256 || crypto.createHash("sha256").update(content).digest("hex") !== document.checksum_sha256) throw new ConflictError("Tệp đã thay đổi; hãy tải lại");
    await this.audit("DOCUMENT_SUBMISSION_DOWNLOADED", actor, id);
    return { document, content };
  }
  async changeSubmission(id: string, expected: string, input: Partial<UploadInput>, actor: UserRecord, decision?: "APPROVED" | "REJECTED" | "WITHDRAWN", reason?: string) {
    actor = { ...await this.currentUser(actor) };
    if (decision === "APPROVED" || decision === "REJECTED") await this.currentAdmin(actor);
    const previous = { ...await this.submission(id, actor) };
    if (previous.status !== "PENDING_REVIEW" || previous.updated_at.toISOString() !== expected) throw new ConflictError("Bản gửi đã thay đổi hoặc đã được xử lý; hãy tải lại");
    if (decision === "REJECTED" && !reason?.trim()) throw new ValidationError("Cần ghi lý do từ chối");
    const category = input.category_id ?? previous.category_id, department = input.department_id ?? previous.department_id;
    const accessLevel = input.access_level ?? previous.access_level;
    if (!decision || decision === "APPROVED") await this.assertActiveMasterData(category, department);
    const departments = accessLevel === "RESTRICTED" ? input.allowed_department_ids ?? previous.allowed_department_ids : [];
    const users = accessLevel === "RESTRICTED" ? input.allowed_user_ids ?? (actor.role !== "ADMIN" ? [actor.id] : previous.allowed_user_ids) : [];
    const acl = !decision || decision === "APPROVED" ? await this.validateAcl(accessLevel, departments, users) : undefined;
    if (!this.repo.updateSubmission) throw new DependencyUnavailableError("Duyệt tài liệu chưa được bật");
    await this.currentUser(actor);
    if (decision === "APPROVED" || decision === "REJECTED") await this.currentAdmin(actor);
    const now = new Date(Math.max(Date.now(), previous.updated_at.getTime() + 1));
    const values: Partial<DocumentRecord> = { updated_at: now };
    if (!decision || decision === "APPROVED") Object.assign(values, { title: input.title ?? previous.title, description: input.description ?? previous.description, version: input.version ?? previous.version, category_id: category, department_id: department, access_level: accessLevel, allowed_department_ids: acl!.allowedDepartmentIds, allowed_user_ids: acl!.allowedUserIds });
    if (decision) {
      if ((previous.submission_history?.length ?? 0) >= 100) throw new ConflictError("Bản gửi đã đạt giới hạn lịch sử kiểm duyệt");
      Object.assign(values, { validity: decision === "APPROVED" ? { from: publicationDay(now), until: null } : null, status: decision === "APPROVED" ? "PENDING" : decision, review_decision: decision, review_reason: reason?.trim() ?? "", reviewed_at: now, reviewed_by: actor.id, submission_history: [...previous.submission_history ?? [], { action: decision, actor_user_id: actor.id, at: now, ...(reason?.trim() ? { reason: reason.trim() } : {}) }] });
    }
    const updated = await this.repo.updateSubmission(previous, values);
    if (!updated) throw new ConflictError("Bản gửi đã thay đổi hoặc đã được xử lý; hãy tải lại");
    // Approval commits PENDING durably; the worker sweep recovers a queue outage.
    if (decision === "APPROVED") try { await this.queue?.enqueue({ documentId: id }); } catch { /* Durable PENDING backlog. */ }
    await this.audit(`DOCUMENT_SUBMISSION_${decision ?? "UPDATED"}`, actor, id);
    return updated;
  }
  async resubmit(id: string, expected: string, input: Partial<UploadInput>, actor: UserRecord, replacement?: Pick<UploadInput, "temporary_path" | "buffer" | "mime_type" | "original_file_name">) {
    actor = { ...await this.currentUser(actor) };
    const previous = { ...await this.submission(id, actor) };
    if (previous.created_by !== actor.id) throw new NotFoundError("Không tìm thấy tài liệu gửi");
    if (previous.status !== "REJECTED" || previous.updated_at.toISOString() !== expected) throw new ConflictError("Chỉ gửi lại bản bị từ chối chưa thay đổi; hãy tải lại danh sách");
    if (!this.repo.updateSubmission) throw new DependencyUnavailableError("Gửi lại tài liệu chưa được bật");
    const history = [...previous.submission_history ?? []];
    if (!history.length && previous.reviewed_at && previous.reviewed_by) history.push({ action: "REJECTED", at: previous.reviewed_at, actor_user_id: previous.reviewed_by, reason: previous.review_reason });
    if (history.length >= 99) throw new ConflictError("Bản gửi đã đạt giới hạn lịch sử kiểm duyệt");
    const category = input.category_id ?? previous.category_id, department = input.department_id ?? previous.department_id;
    const accessLevel = input.access_level ?? previous.access_level;
    await this.assertActiveMasterData(category, department);
    const acl = await this.validateAcl(accessLevel, [], accessLevel === "RESTRICTED" ? [actor.id] : []);
    const now = new Date(Math.max(Date.now(), previous.updated_at.getTime() + 1));
    const values: Partial<DocumentRecord> = { title: input.title ?? previous.title, description: input.description ?? previous.description, category_id: category, department_id: department, access_level: accessLevel, allowed_department_ids: acl.allowedDepartmentIds, allowed_user_ids: acl.allowedUserIds, status: "PENDING_REVIEW", submitted_at: now, updated_at: now, review_decision: undefined, review_reason: undefined, reviewed_at: undefined, reviewed_by: undefined, submission_history: [...history, { action: "RESUBMITTED", actor_user_id: actor.id, at: now }] };
    let stored: string | undefined, committed = false;
    try {
      if (replacement) {
        const fileType = uploadFileType(replacement); if (!fileType) throw new UnsupportedMediaTypeError();
        const size = replacement.buffer?.length ?? (replacement.temporary_path ? (await fsp.stat(replacement.temporary_path)).size : 0);
        if (!size) throw new ValidationError("File không được để trống"); if (size > this.maxUploadBytes) throw new PayloadTooLargeError();
        if (fileType === "XLS") await this.validateLegacySpreadsheet(replacement.original_file_name, replacement); else await this.validateFileContent(fileType, replacement.original_file_name, replacement);
        const checksum = await this.checksum(replacement);
        stored = await this.storage.save({ content: replacement.buffer, temporaryPath: replacement.temporary_path, mimeType: replacement.mime_type, originalName: replacement.original_file_name });
        Object.assign(values, { storage_key: stored, original_file_name: replacement.original_file_name, file_type: fileType, mime_type: storedMime(fileType, replacement.mime_type), file_size: size, checksum_sha256: checksum, file_versions: [...previous.file_versions ?? [], { ...currentFileVersion(previous), replaced_at: now }], file_revision: (previous.file_revision ?? 0) + 1, file_updated_at: now, file_uploaded_by: actor.id });
      }
      await this.currentUser(actor);
      const updated = await this.repo.updateSubmission(previous, values);
      if (!updated) throw new ConflictError("Bản gửi đã thay đổi; hãy tải lại danh sách");
      committed = true;
      await this.audit("DOCUMENT_SUBMISSION_RESUBMITTED", actor, id);
      return updated;
    } finally { if (stored && !committed) await this.storage.delete(stored); }
  }
  private async saveUpload(input: UploadInput, actor: UserRecord, submission: boolean): Promise<DocumentRecord> {
    const file_type = uploadFileType(input); if (!file_type) throw new UnsupportedMediaTypeError();
    const fileSize = input.buffer?.length ?? (input.temporary_path ? (await fsp.stat(input.temporary_path)).size : 0);
    if (fileSize === 0) throw new ValidationError("File không được để trống");
    if (fileSize > this.maxUploadBytes) throw new PayloadTooLargeError();
    if (file_type === "XLS") await this.validateLegacySpreadsheet(input.original_file_name, input);
    else await this.validateFileContent(file_type, input.original_file_name, input);
    const department = await this.assertActiveMasterData(input.category_id, input.department_id);
    const acl = await this.validateAcl(input.access_level, input.allowed_department_ids ?? [], input.allowed_user_ids ?? []);
    const checksum_sha256 = await this.checksum(input);
    const storage_key = await this.storage.save({ content: input.buffer, temporaryPath: input.temporary_path, mimeType: input.mime_type, originalName: input.original_file_name });
    const now = new Date();
    let committed = false;
    try {
      await this.currentUser(actor);
      if (!submission) await this.currentAdmin(actor);
      const from = publicationDay(now);
      if (input.validity?.until && input.validity.until < from) throw new ValidationError("Ngày hết hạn không được trước ngày tải lên");
      const created = await this.createWithDocumentCode(documentCodePrefix(department.code, now), { validity: submission ? null : { from, until: input.validity?.until ?? null }, title: input.title, description: input.description, original_file_name: input.original_file_name, storage_key, file_type, mime_type: storedMime(file_type, input.mime_type), file_size: fileSize, checksum_sha256, category_id: input.category_id, department_id: input.department_id, access_level: input.access_level, allowed_department_ids: acl.allowedDepartmentIds, allowed_user_ids: acl.allowedUserIds, version: INITIAL_DOCUMENT_VERSION, status: submission ? "PENDING_REVIEW" : "PENDING", ...(submission ? { submitted_at: now } : {}), processing_attempts: 0, chunk_count: 0, created_by: actor.id, created_at: now, updated_at: now });
      committed = true;
      // A private submission never enters processing, summaries, search or RAG.
      let result = created;
      if (!submission) try { await this.queue?.enqueue({ documentId: created.id }); } catch { result = await this.repo.update(created.id, { status: "FAILED", processing_error: { code: "QUEUE_UNAVAILABLE", message: "Processing queue unavailable" }, updated_at: new Date() }) ?? created; }
      await this.audit(submission ? "DOCUMENT_SUBMITTED" : "DOCUMENT_UPLOADED", actor, created.id);
      return result;
    } finally { if (!committed) await this.storage.delete(storage_key); }
  }
  private async createWithDocumentCode(prefix: string, record: Omit<DocumentRecord, "id" | "document_code">) {
    for (let suffix = 1; suffix <= 999; suffix += 1) {
      const document_code = prefix + "-" + String(suffix).padStart(3, "0");
      try { return await this.repo.create({ ...record, document_code }); }
      catch (error) { if (!(error instanceof DocumentCodeConflictError)) throw error; }
    }
    throw new ConflictError("Hết mã tài liệu trong giây này. Vui lòng gửi lại.");
  }
  async list(filter: DocumentListFilter, actor: UserRecord) { const context = actor.role === "ADMIN" ? "MANAGE" : "CONSUME"; const accessFilter = this.accessFilterFactory ? this.accessFilterFactory(actor, context) : this.access.buildReadableDocumentFilter(actor, context); return this.repo.list(filter, accessFilter, actor.id); }
  async get(id: string, actor: UserRecord) { const d = await this.repo.findById(id); if (!d || d.deleted_at || submissionOnlyStatuses.some(status => status === d.status) || !this.access.canReadDocument(actor, d, actor.role === "ADMIN" ? "MANAGE" : "CONSUME")) throw new NotFoundError("Không tìm thấy tài liệu"); return d; }
  async recordOpen(id: string, actor: UserRecord) { await this.get(id, actor); if (!this.recentlyOpened) throw new DependencyUnavailableError("Lịch sử mở tài liệu chưa được bật"); await this.recentlyOpened.recordOpen(actor.id, id, new Date()); }
  async listRecentlyOpened(limit: number, actor: UserRecord) { if (!this.recentlyOpened) throw new DependencyUnavailableError("Lịch sử mở tài liệu chưa được bật"); const context = actor.role === "ADMIN" ? "MANAGE" : "CONSUME"; const accessFilter = this.accessFilterFactory ? this.accessFilterFactory(actor, context) : this.access.buildReadableDocumentFilter(actor, context); return this.recentlyOpened.listRecent(actor.id, limit, accessFilter); }
  async listUserRecentlyOpened(userId: string, limit: number, actor: UserRecord) { if (actor.role !== "ADMIN") throw new ForbiddenError(); if (!this.users) throw new DependencyUnavailableError("Kho người dùng chưa được bật"); const target = await this.users.findById(userId); if (!target) throw new NotFoundError("Không tìm thấy người dùng"); if (!this.recentlyOpened) throw new DependencyUnavailableError("Lịch sử mở tài liệu chưa được bật"); const context = target.role === "ADMIN" ? "MANAGE" : "CONSUME"; const accessFilter = this.accessFilterFactory ? this.accessFilterFactory(target, context) : this.access.buildReadableDocumentFilter(target, context); return this.recentlyOpened.listRecent(target.id, limit, accessFilter); }
  async addBookmark(id: string, actor: UserRecord) { await this.get(id, actor); if (!this.bookmarks) throw new DependencyUnavailableError("Đánh dấu tài liệu chưa được bật"); await this.bookmarks.add(actor.id, id, new Date()); }
  async removeBookmark(id: string, actor: UserRecord) { if (!this.bookmarks) throw new DependencyUnavailableError("Đánh dấu tài liệu chưa được bật"); await this.bookmarks.remove(actor.id, id); }
  async listBookmarks(limit: number, actor: UserRecord) { if (!this.bookmarks) throw new DependencyUnavailableError("Đánh dấu tài liệu chưa được bật"); const context = actor.role === "ADMIN" ? "MANAGE" : "CONSUME"; const accessFilter = this.accessFilterFactory ? this.accessFilterFactory(actor, context) : this.access.buildReadableDocumentFilter(actor, context); return this.bookmarks.list(actor.id, limit, accessFilter); }
  async update(id: string, values: Partial<DocumentRecord>, actor: UserRecord) { if (actor.role !== "ADMIN") throw new ForbiddenError(); const existing = await this.repo.findById(id); if (!existing || existing.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu");
    if (values.validity !== undefined) {
      const from = documentPeriod(existing)?.from;
      const until = values.validity?.until ?? null;
      if (!from || (values.validity?.from && values.validity.from !== from) || (until && until < from)) {
        throw new ValidationError("Ngày bắt đầu cố định. Ngày hết hạn phải từ ngày có hiệu lực trở đi.");
      }
      values = { ...values, validity: { from, until } };
    }
    if (Object.keys(values).length === 1 && values.validity !== undefined) {
      const updated = await this.repo.update(id, { validity: values.validity, updated_at: new Date() });
      if (!updated) throw new NotFoundError("Không tìm thấy tài liệu");
      await this.audit("DOCUMENT_UPDATED", actor, id);
      return updated;
    }
    const categoryId = values.category_id ?? existing.category_id; const departmentId = values.department_id ?? existing.department_id; await this.assertActiveMasterData(categoryId, departmentId); const accessLevel = values.access_level ?? existing.access_level; const submittedAcl = values.allowed_department_ids !== undefined || values.allowed_user_ids !== undefined; const departmentAcl = accessLevel === "RESTRICTED" || submittedAcl ? values.allowed_department_ids ?? existing.allowed_department_ids : []; const userAcl = accessLevel === "RESTRICTED" || submittedAcl ? values.allowed_user_ids ?? existing.allowed_user_ids : []; const acl = await this.validateAcl(accessLevel, departmentAcl, userAcl); const d = await this.repo.update(id, { ...values, access_level: accessLevel, allowed_department_ids: acl.allowedDepartmentIds, allowed_user_ids: acl.allowedUserIds, updated_at: new Date(Math.max(Date.now(), existing.updated_at.getTime() + 1)) }); if (!d) throw new NotFoundError("Không tìm thấy tài liệu"); await this.audit("DOCUMENT_UPDATED", actor, id); return d; }
  async remove(id: string, actor: UserRecord) {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    const finalizeAudio = await this.cleanupAudio?.(id, actor);
    try {
      const document = await this.repo.softDelete(id, actor.id);
      if (!document) throw new NotFoundError("Không tìm thấy tài liệu");
      try {
        // Retain the tombstone and its version keys until every stored file is removed.
        await Promise.all([document.storage_key, ...(document.file_versions ?? []).map((item) => item.storage_key)].map((key) => this.storage.delete(key)));
        await this.repo.cleanupResources(id);
        await this.repo.completeCleanup(id);
      } catch { await this.repo.failCleanup(id, { code: "CLEANUP_FAILED", message: "Document cleanup could not be completed" }); }
      await this.audit("DOCUMENT_DELETED", actor, id);
      return document;
    } finally { await finalizeAudio?.(); }
  }
  async retryCleanup(id: string) { const d = await this.repo.findById(id); if (!d?.deleted_at || !d.cleanup_pending) return; try { await Promise.all([d.storage_key, ...(d.file_versions ?? []).map((item) => item.storage_key)].map((key) => this.storage.delete(key))); await this.repo.cleanupResources(id); await this.repo.completeCleanup(id); } catch { await this.repo.failCleanup(id, { code: "CLEANUP_FAILED", message: "Document cleanup could not be completed" }); } }
  async retry(id: string, actor: UserRecord) { if (actor.role !== "ADMIN") throw new ForbiddenError(); const existing = await this.repo.findById(id); if (!existing || existing.deleted_at) throw new NotFoundError("Không tìm thấy tài liệu"); if (existing.status !== "FAILED") throw new ConflictError("Only failed documents can be retried"); const updated = await this.repo.retryFailed(id); if (!updated) throw new ConflictError("Document processing retry is already active"); try { await this.queue?.enqueue({ documentId: id }); } catch { await this.repo.update(id, { status: "FAILED", processing_error: { code: "QUEUE_UNAVAILABLE", message: "Processing queue unavailable" }, updated_at: new Date() }); } await this.audit("DOCUMENT_RETRY_REQUESTED", actor, id); return updated; }
  async download(id: string, actor: UserRecord) {
    const document = await this.assertReadingAccess(id, actor);
    let content: Buffer;
    try { content = await this.storage.read(document.storage_key); }
    catch { await this.audit("DOCUMENT_DOWNLOADED", actor, id, "FAILURE"); throw new DependencyUnavailableError("Document file is unavailable"); }
    await this.audit("DOCUMENT_DOWNLOADED", actor, id);
    const current = await this.assertReadingAccess(id, actor);
    if (current.storage_key !== document.storage_key) throw new ConflictError("Tệp đã thay đổi; hãy tải lại");
    return { document: current, content };
  }
  async media(id: string, mediaRef: string, actor: UserRecord) { const d = await this.get(id, actor); let content: Buffer; try { content = await this.storage.read(d.storage_key); } catch { throw new DependencyUnavailableError("Document file is unavailable"); } const media = await readDocumentMedia(d.file_type, content, mediaRef); if (!media) throw new NotFoundError("Không tìm thấy ảnh trong tài liệu"); return media; }
  async recordStructuredContentUpdate(id: string, actor: UserRecord) { if (actor.role !== "ADMIN") throw new ForbiddenError(); await this.audit("DOCUMENT_STRUCTURED_CONTENT_UPDATED", actor, id); }
  private async assertActiveMasterData(categoryId: string, departmentId: string) { const [category, department] = await Promise.all([this.master.findCategoryById(categoryId), this.master.findDepartmentById(departmentId)]); if (!category || category.status !== "ACTIVE" || !department || department.status !== "ACTIVE") throw new ValidationError("Danh mục và phòng ban phải đang hoạt động"); return department; }
  private async validateAcl(accessLevel: DocumentRecord["access_level"], departmentIds: string[], userIds: string[]) { const allowedDepartmentIds = [...new Set(departmentIds)]; const allowedUserIds = [...new Set(userIds)]; if (accessLevel !== "RESTRICTED" && (allowedDepartmentIds.length || allowedUserIds.length)) throw new ValidationError(`${accessLevel} documents cannot have an allowlist`); if (accessLevel === "RESTRICTED" && !(allowedDepartmentIds.length || allowedUserIds.length)) throw new ValidationError("Tài liệu hạn chế yêu cầu danh sách cho phép"); const departmentValidity = await Promise.all(allowedDepartmentIds.map(async (id) => { const record = await this.master.findDepartmentById(id); return record?.status === "ACTIVE"; })); if (departmentValidity.some((valid) => !valid)) throw new ValidationError("Phòng ban trong danh sách cho phép phải tồn tại và đang hoạt động"); if (this.users) { const userValidity = await Promise.all(allowedUserIds.map(async (id) => Boolean(await this.users!.findById(id)))); if (userValidity.some((valid) => !valid)) throw new ValidationError("Người dùng trong danh sách cho phép phải tồn tại"); } else if (allowedUserIds.length) throw new ValidationError("Tính năng xác thực danh sách người dùng không khả dụng"); return { allowedDepartmentIds, allowedUserIds }; }
  private async checksum(input: DocumentFileInput) { const hash = crypto.createHash("sha256"); if (input.buffer) return hash.update(input.buffer).digest("hex"); for await (const chunk of fs.createReadStream(input.temporary_path!)) hash.update(chunk as Buffer); return hash.digest("hex"); }
  private async validateLegacySpreadsheet(originalName: string, input: DocumentFileInput) { if (!originalName.toLowerCase().endsWith(".xls")) throw new UnsupportedMediaTypeError("File extension does not match its MIME type"); const head = input.buffer?.subarray(0, 4) ?? await this.readHead(input.temporary_path!, 4); if (head.toString("hex") !== "d0cf11e0") throw new UnsupportedMediaTypeError("File content does not match XLS"); }
  private async validateFileContent(fileType: DocumentRecord["file_type"], originalName: string, input: DocumentFileInput) { if (fileType === "TXT" || fileType === "MD") { try { const text = decodePlainText(input.buffer ?? await fsp.readFile(input.temporary_path!)); if (!text.trim()) throw new ValidationError("Text file must not be empty"); } catch (error) { if (error instanceof ValidationError) throw error; throw new UnsupportedMediaTypeError("Text files must contain valid UTF-8 text"); } return; } const extension = originalName.toLowerCase().match(/\.[^.]+$/)?.[0]; if ((fileType === "PDF" && extension !== ".pdf") || (fileType === "DOCX" && extension !== ".docx") || (fileType === "DOC" && extension !== ".doc") || (fileType === "XLSX" && extension !== ".xlsx")) throw new UnsupportedMediaTypeError("File extension does not match its MIME type"); const head = input.buffer?.subarray(0, 5) ?? await this.readHead(input.temporary_path!, 5); if (fileType === "PDF" && head.toString() !== "%PDF-") throw new UnsupportedMediaTypeError("File content does not match PDF"); if ((fileType === "DOCX" || fileType === "XLSX") && head.subarray(0, 4).toString("hex") !== "504b0304") throw new UnsupportedMediaTypeError("File content does not match DOCX/XLSX"); if (fileType === "DOC" && head.subarray(0, 4).toString("hex") !== "d0cf11e0") throw new UnsupportedMediaTypeError("File content does not match DOC"); const markers = await this.scanMarkers(input, fileType === "PDF" ? ["/Encrypt"] : (fileType === "DOCX" || fileType === "XLSX" ? ["[Content_Types].xml", "word/document.xml", "xl/workbook.xml", "vbaProject.bin", "EncryptedPackage"] : [])); if (fileType === "PDF" && markers.has("/Encrypt")) throw new UnsupportedMediaTypeError("Encrypted PDF files are not supported"); if (fileType === "DOCX" && (!markers.has("[Content_Types].xml") || !markers.has("word/document.xml"))) throw new UnsupportedMediaTypeError("Invalid DOCX structure"); if (fileType === "XLSX" && (!markers.has("[Content_Types].xml") || !markers.has("xl/workbook.xml"))) throw new UnsupportedMediaTypeError("Invalid XLSX structure"); if ((fileType === "DOCX" || fileType === "XLSX") && (markers.has("vbaProject.bin") || markers.has("EncryptedPackage"))) throw new UnsupportedMediaTypeError("Macro-enabled or encrypted documents are not supported"); }
  private async readHead(filePath: string, length: number) { const handle = await fsp.open(filePath, "r"); try { const buffer = Buffer.alloc(length); const { bytesRead } = await handle.read(buffer, 0, length, 0); return buffer.subarray(0, bytesRead); } finally { await handle.close(); } }
  private async scanMarkers(input: DocumentFileInput, markers: string[]) { const found = new Set<string>(); let carry = ""; const inspect = (chunk: Buffer) => { const text = carry + chunk.toString("latin1"); for (const marker of markers) if (text.includes(marker)) found.add(marker); carry = text.slice(-256); }; if (input.buffer) inspect(input.buffer); else for await (const chunk of fs.createReadStream(input.temporary_path!)) inspect(chunk as Buffer); return found; }
}
