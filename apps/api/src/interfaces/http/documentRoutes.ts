import { Router, Request } from "express";
import multer from "multer";
import crypto from "crypto";
import fs from "fs/promises";
import os from "os";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import { AuthService } from "../../domain/auth/AuthService";
import { DocumentService } from "../../domain/documents/DocumentService";
import { toDocumentDto } from "../../domain/documents/types";
import { authenticate, requireAdmin } from "./authMiddleware";
import { adminDocumentUpload, resubmitDocument, schemas, validate } from "./validation";
import { NotFoundError, ValidationError } from "../../common/errors/AppError";
import { ConflictError, DependencyUnavailableError } from "../../common/errors/httpErrors";
import { PayloadTooLargeError, UnsupportedMediaTypeError } from "../../common/errors/httpErrors";
import type { ProcessingQueue } from "../../infrastructure/queue/ProcessingQueue";
import { TableNormalizer } from "../../domain/processing/TableNormalizer";
import type { SourceDocumentReadingService } from "../../domain/documents/SourceDocumentReadingService";
import type { DocumentPreviewProvider } from "../../domain/documents/DocumentPreviewService";

export function decodeMultipartFilename(value: string): string {
  // Busboy/Multer may expose an RFC 7578 UTF-8 filename as latin1. Decode only
  // when the conversion is lossless so already-correct Unicode remains intact.
  const decoded = Buffer.from(value, "latin1").toString("utf8");
  if (decoded.includes("\uFFFD") || Buffer.from(decoded, "utf8").toString("latin1") !== value) return value;
  return decoded.normalize("NFC");
}

export function createDocumentRouter(auth: AuthService, service: DocumentService, maxUploadBytes: number, processingRepository?: import("../../domain/processing/types").ProcessingRepository, processingQueue?: ProcessingQueue, documentPreview?: DocumentPreviewProvider, sourceReading?: SourceDocumentReadingService): Router { const router = Router(); const logged = authenticate(auth); const admin = [logged, requireAdmin(auth)]; const receiveFile = multer({ storage: multer.diskStorage({ destination: os.tmpdir(), filename: (_req, _file, callback) => callback(null, `document-upload-${crypto.randomUUID()}`) }), limits: { fileSize: maxUploadBytes, files: 1, fields: 20, fieldSize: 16 * 1024, parts: 21 }, fileFilter: (_req, file, callback) => { const allowed = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]; if (!allowed.includes(file.mimetype) && !(["text/plain", "text/markdown", "text/x-markdown", "application/octet-stream"].includes(file.mimetype) && /\.(?:txt|md)$/iu.test(file.originalname))) return callback(new UnsupportedMediaTypeError()); callback(null, true); } }).single("file"); const multipart = ((req, res, next) => { if (!req.is("multipart/form-data")) return next(new ValidationError("multipart/form-data is required")); receiveFile(req, res, (error) => { if (error instanceof multer.MulterError) { if (error.code === "LIMIT_FILE_SIZE") return next(new PayloadTooLargeError("Tệp vượt giới hạn " + maxUploadBytes + " byte")); return next(new ValidationError("Thông tin gửi kèm tệp không hợp lệ hoặc vượt giới hạn")); } if (error) return next(error); next(); }); }) as import("express").RequestHandler;
  router.get("/upload-limits", logged, (_req, res) => { res.json({data: {max_bytes: maxUploadBytes}}); });
  const id = (req: Request) => (req.params as { documentId: string }).documentId;
  const submissionLimiter = rateLimit({ windowMs: 15 * 60_000, limit: env.SUBMISSION_RATE_LIMIT_PER_15_MINUTES, standardHeaders: true, legacyHeaders: false, keyGenerator: req => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Bạn đã gửi nhiều tài liệu; hãy thử lại sau")) });
  router.get("/document-submissions", logged, validate("query", schemas.listSubmissions), async (req, res, next) => {
    try {
      const { page, limit, status, ...filters } = req.validated as import("zod").infer<typeof schemas.listSubmissions>;
      const result = await service.submissions(page, limit, req.currentUser!, status, filters);
      res.setHeader("Cache-Control", "private, no-store").json({ data: result.documents.map(d => ({ ...toDocumentDto(d, req.currentUser!.role === "ADMIN", true), ...(req.currentUser!.role === "ADMIN" ? { submitter_name: result.names[d.created_by] ?? null } : {}) })), meta: { page, limit, total: result.total, total_pages: Math.ceil(result.total / limit), ...(result.counts ? { status_counts: result.counts } : {}) } });
    } catch (error) { next(error); }
  });
  router.post("/document-submissions", logged, submissionLimiter, validate("query", schemas.emptyQuery), multipart, async (req, res, next) => {
    try {
      if (!req.file) throw new ValidationError("file is required");
      const parsed = schemas.uploadDocument.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("Request validation failed", parsed.error.issues.map(issue => ({ path: issue.path.join("."), message: issue.message })));
      const document = await service.submit({ ...parsed.data, temporary_path: req.file.path, mime_type: req.file.mimetype, original_file_name: decodeMultipartFilename(req.file.originalname) }, req.currentUser!);
      res.status(201).json({ data: toDocumentDto(document, req.currentUser!.role === "ADMIN", true) });
    } catch (error) { next(error); }
    finally { if (req.file?.path) await fs.rm(req.file.path, { force: true }).catch(() => undefined); }
  });
  router.get("/document-submissions/:documentId/download", logged, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try {
      const { document, content } = await service.downloadSubmission(id(req), req.currentUser!);
      res.type(document.mime_type).setHeader("Cache-Control", "private, no-store").setHeader("X-Content-Type-Options", "nosniff").setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(document.original_file_name)}`).send(content);
    } catch (error) { next(error); }
  });
  router.get("/document-submissions/:documentId/preview", ...admin, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try {
      if (!documentPreview?.renderSubmission) throw new DependencyUnavailableError("Chưa bật xem trước bản gửi");
      const { content, mimeType } = await documentPreview.renderSubmission(id(req), req.currentUser!);
      res.type(mimeType).setHeader("Cache-Control", "private, no-store").setHeader("X-Content-Type-Options", "nosniff").send(content);
    } catch (error) { next(error); }
  });
  router.patch("/document-submissions/:documentId", logged, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), validate("body", schemas.editSubmission), async (req, res, next) => {
    try { const { expected_updated_at, ...input } = req.validated as import("zod").infer<typeof schemas.editSubmission>; res.json({ data: toDocumentDto(await service.changeSubmission(id(req), expected_updated_at, input, req.currentUser!), req.currentUser!.role === "ADMIN", true) }); } catch (error) { next(error); }
  });
  router.post("/document-submissions/:documentId/review", ...admin, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), validate("body", schemas.reviewSubmission), async (req, res, next) => {
    try { const { expected_updated_at, decision, reason, ...input } = req.validated as import("zod").infer<typeof schemas.reviewSubmission>; res.json({ data: toDocumentDto(await service.changeSubmission(id(req), expected_updated_at, input, req.currentUser!, decision, reason), true) }); } catch (error) { next(error); }
  });
  router.post("/document-submissions/:documentId/resubmit", logged, submissionLimiter, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), multipart, async (req, res, next) => {
    try {
      const parsed = resubmitDocument.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("Request validation failed", parsed.error.issues.map(issue => ({ path: issue.path.join("."), message: issue.message })));
      const { expected_updated_at, ...input } = parsed.data;
      const replacement = req.file ? { temporary_path: req.file.path, mime_type: req.file.mimetype, original_file_name: decodeMultipartFilename(req.file.originalname) } : undefined;
      res.setHeader("Cache-Control", "private, no-store").json({ data: toDocumentDto(await service.resubmit(id(req), expected_updated_at, input, req.currentUser!, replacement), req.currentUser!.role === "ADMIN", true) });
    } catch (error) { next(error); }
    finally { if (req.file?.path) await fs.rm(req.file.path, { force: true }).catch(() => undefined); }
  });
  router.post("/document-submissions/:documentId/withdraw", logged, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), validate("body", schemas.withdrawSubmission), async (req, res, next) => {
    try { const { expected_updated_at } = req.validated as { expected_updated_at: string }; res.json({ data: toDocumentDto(await service.changeSubmission(id(req), expected_updated_at, {}, req.currentUser!, "WITHDRAWN"), req.currentUser!.role === "ADMIN", true) }); } catch (error) { next(error); }
  });
  router.get("/users/:userId/recent-documents", ...admin, validate("params", schemas.userId), (req, _res, next) => { req.params = req.validated as { userId: string }; next(); }, validate("query", schemas.recentlyOpened), async (req, res, next) => { try { const { limit } = req.validated as { limit: number }; const rows = await service.listUserRecentlyOpened(req.params.userId!, limit, req.currentUser!); res.json({ data: rows.map((row) => ({ ...toDocumentDto(row.document), recently_opened_at: row.opened_at.toISOString() })) }); } catch (e) { next(e); } });
  router.get("/documents", logged, validate("query", schemas.listDocuments), async (req, res, next) => { try { const result = await service.list(req.validated as never, req.currentUser!); res.json({ data: result.documents.map((item) => toDocumentDto(item, req.currentUser?.role === "ADMIN")), meta: { page: (req.validated as { page: number }).page, limit: (req.validated as { limit: number }).limit, total: result.total, total_pages: Math.ceil(result.total / (req.validated as { limit: number }).limit) } }); } catch (e) { next(e); } });
  router.get("/documents/recent", logged, validate("query", schemas.recentlyOpened), async (req, res, next) => { try { const { limit } = req.validated as { limit: number }; const rows = await service.listRecentlyOpened(limit, req.currentUser!); res.json({ data: rows.map((row) => ({ ...toDocumentDto(row.document, req.currentUser?.role === "ADMIN"), recently_opened_at: row.opened_at.toISOString() })) }); } catch (e) { next(e); } });
  router.get("/documents/bookmarks", logged, validate("query", schemas.recentlyOpened), async (req, res, next) => { try { const { limit } = req.validated as { limit: number }; const rows = await service.listBookmarks(limit, req.currentUser!); res.json({ data: rows.map((row) => ({ ...toDocumentDto(row.document, req.currentUser?.role === "ADMIN"), bookmarked_at: row.bookmarked_at.toISOString() })) }); } catch (e) { next(e); } });
  router.post("/documents", ...admin, multipart, async (req, res, next) => { try { if (!req.file) throw new ValidationError("file is required"); const parsed = adminDocumentUpload.safeParse(req.body); if (!parsed.success) throw new ValidationError("Request validation failed", parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))); const b = parsed.data; const d = await service.upload({ temporary_path: req.file.path, mime_type: req.file.mimetype, original_file_name: decodeMultipartFilename(req.file.originalname), ...b }, req.currentUser!); res.status(201).json({ data: toDocumentDto(d, true) }); } catch (e) { next(e); } finally { if (req.file?.path) await fs.rm(req.file.path, { force: true }).catch(() => undefined); } });
  router.get("/documents/:documentId/versions/compare", logged, validate("params", schemas.documentId), validate("query", schemas.compareVersions), async (req, res, next) => {
    try {
      const { from, to } = req.validated as { from: number; to: number };
      res.setHeader("Cache-Control", "private, no-store").json({ data: await service.compareVersions(id(req), from, to, req.currentUser!) });
    } catch (error) { next(error); }
  });
  router.get("/documents/:documentId/versions", logged, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), async (req, res, next) => {
    try { res.setHeader("Cache-Control", "private, no-store").json({ data: await service.fileVersions(id(req), req.currentUser!) }); } catch (error) { next(error); }
  });
  router.get("/documents/:documentId/versions/:fileRevision/download", ...admin, validate("query", schemas.emptyQuery), validate("params", schemas.documentFileRevision), async (req, res, next) => {
    try {
      const { file, content } = await service.downloadFileVersion(id(req), Number(req.params.fileRevision), req.currentUser!);
      res.type(file.mime_type).setHeader("Cache-Control", "private, no-store").setHeader("X-Content-Type-Options", "nosniff")
        .setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.original_file_name)}`).send(content);
    } catch (error) { next(error); }
  });
  router.post("/documents/:documentId/versions", ...admin, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), multipart, async (req, res, next) => {
    try {
      if (!req.file) throw new ValidationError("file is required");
      const parsed = schemas.uploadDocumentVersion.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("Request validation failed", parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })));
      const document = await service.uploadFileVersion(id(req), { ...parsed.data, temporary_path: req.file.path, mime_type: req.file.mimetype, original_file_name: decodeMultipartFilename(req.file.originalname) }, req.currentUser!);
      res.status(202).json({ data: toDocumentDto(document, true) });
    } catch (error) { next(error); }
    finally { if (req.file?.path) await fs.rm(req.file.path, { force: true }).catch(() => undefined); }
  });
  router.get("/documents/:documentId/file-metadata", logged, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { res.setHeader("Cache-Control", "private, no-store").json({ data: await service.fileMetadata(id(req), req.currentUser!) }); }
    catch (error) { next(error); }
  });
  router.get("/documents/:documentId", logged, validate("params", schemas.documentId), async (req, res, next) => { try { res.json({ data: toDocumentDto(await service.get(id(req), req.currentUser!), req.currentUser?.role === "ADMIN") }); } catch (e) { next(e); } });
  router.post("/documents/:documentId/open", logged, validate("params", schemas.documentId), async (req, res, next) => { try { await service.recordOpen(id(req), req.currentUser!); res.status(204).send(); } catch (e) { next(e); } });
  router.put("/documents/:documentId/bookmark", logged, validate("params", schemas.documentId), async (req, res, next) => { try { await service.addBookmark(id(req), req.currentUser!); res.status(204).send(); } catch (e) { next(e); } });
  router.delete("/documents/:documentId/bookmark", logged, validate("params", schemas.documentId), async (req, res, next) => { try { await service.removeBookmark(id(req), req.currentUser!); res.status(204).send(); } catch (e) { next(e); } });
  router.patch("/documents/:documentId", ...admin, validate("params", schemas.documentId), validate("body", schemas.updateDocument), async (req, res, next) => { try { res.json({ data: toDocumentDto(await service.update(id(req), req.validated as never, req.currentUser!), true) }); } catch (e) { next(e); } });
  router.delete("/documents/:documentId", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { await service.remove(id(req), req.currentUser!); res.status(204).send(); } catch (e) { next(e); } });
  router.get("/documents/:documentId/download", logged, validate("params", schemas.documentId), async (req, res, next) => { try { const { document, content } = await service.download(id(req), req.currentUser!); const disposition = req.query.inline === "true" ? "inline" : "attachment"; res.type(document.mime_type).setHeader("Content-Disposition", `${disposition}; filename*=UTF-8''${encodeURIComponent(document.original_file_name)}`).send(content); } catch (e) { next(e); } });
  router.get("/documents/:documentId/preview", logged, validate("params", schemas.documentId), validate("query", schemas.documentPreviewQuery), async (req, res, next) => {
    try {
      const metadata = await service.get(id(req), req.currentUser!);
      const reading = req.query.purpose === "reading";
      if (reading && !["PDF", "DOC", "DOCX"].includes(metadata.file_type)) throw new UnsupportedMediaTypeError("Bản đọc phân trang dành cho PDF/DOC/DOCX");
      if (!documentPreview) throw new DependencyUnavailableError("Document preview is not enabled");
      const { document, content } = await documentPreview.render(id(req), req.currentUser!);
      const previewName = document.original_file_name.replace(/\.[^.]+$/u, "") + ".pdf";
      res.type("application/pdf").setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(previewName)}`).setHeader("Cache-Control", "private, no-store").setHeader("X-Content-Type-Options", "nosniff").send(content);
    } catch (error) { next(error); }
  });
  router.get("/documents/:documentId/reading", logged, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try {
      await service.get(id(req), req.currentUser!);
      if (!sourceReading) throw new DependencyUnavailableError("Bản đọc từ tệp gốc chưa được bật");
      const structured = await processingRepository?.getStructuredDocument(id(req));
      const reading = await sourceReading.render(id(req), req.currentUser!, structured?.revision ?? 0);
      const current = await processingRepository?.getStructuredDocument(id(req));
      if ((current?.revision ?? 0) !== (structured?.revision ?? 0)) throw new ConflictError("Nội dung đã thay đổi; vui lòng tải lại");
      res.setHeader("Cache-Control", "private, no-store").setHeader("X-Content-Type-Options", "nosniff").json({ data: reading });
    } catch (error) { next(error); }
  });
  router.get("/documents/:documentId/media/:mediaRef", logged, validate("params", schemas.documentMedia), async (req, res, next) => { try { const mediaRef = (req.params as { mediaRef: string }).mediaRef; const media = await service.media(id(req), mediaRef, req.currentUser!); res.type(media.mimeType).setHeader("Cache-Control", "private, max-age=3600").setHeader("X-Content-Type-Options", "nosniff").send(media.content); } catch (e) { next(e); } });
  router.post("/documents/:documentId/process/retry", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { res.status(202).json({ data: toDocumentDto((await service.retry(id(req), req.currentUser!))!, true) }); } catch (e) { next(e); } });
  router.post("/documents/:documentId/process/reindex", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { await service.get(id(req), req.currentUser!); if (!processingRepository) throw new DependencyUnavailableError("Processing not enabled"); const result = await processingRepository.requestContentReindex(id(req)); if (result === "NOT_FOUND") throw new NotFoundError("Không tìm thấy nội dung có cấu trúc"); if (result === "CONFLICT") throw new ConflictError("Tài liệu không ở trạng thái READY hoặc đã được yêu cầu xử lý"); await processingQueue?.enqueue({ documentId: id(req) }); res.status(202).json({ data: { document_id: id(req), status: "PENDING", processing_source: "CONTENT" } }); } catch (e) { next(e); } });
  router.post("/documents/:documentId/process/reextract", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { await service.get(id(req), req.currentUser!); if (!processingRepository?.requestOriginalReprocess) throw new DependencyUnavailableError("Processing not enabled"); const result = await processingRepository.requestOriginalReprocess(id(req)); if (result === "NOT_FOUND") throw new NotFoundError("Không tìm thấy tài liệu gốc"); if (result === "CONFLICT") throw new ConflictError("Tài liệu không ở trạng thái READY hoặc đã được yêu cầu xử lý"); await processingQueue?.enqueue({ documentId: id(req) }); res.status(202).json({ data: { document_id: id(req), status: "PENDING", processing_source: "ORIGINAL" } }); } catch (e) { next(e); } });
  router.get("/documents/:documentId/text", logged, validate("params", schemas.documentId), async (req, res, next) => { try { const document = await service.get(id(req), req.currentUser!); if (!processingRepository || (document.status !== "READY" && (document.file_revision ?? 0) > 0 && document.processing_source !== "CONTENT")) return res.json({ data: { text: "" } }); const text = await processingRepository.getRawText(id(req)); const structured = await processingRepository.getStructuredDocument(id(req)); const reading = structured ? await service.readingDocument(id(req), req.currentUser!, structured) : undefined; res.json({ data: { text: text ?? "", structured: reading } }); } catch (e) { next(e); } });
  router.patch("/documents/:documentId/structured-document", ...admin, validate("params", schemas.documentId), validate("body", schemas.updateStructuredDocument), async (req, res, next) => { try { const document = await service.get(id(req), req.currentUser!); if (document.status !== "READY") throw new ConflictError("Chỉ tài liệu READY mới có thể chỉnh sửa văn bản"); if (!processingRepository) throw new DependencyUnavailableError("Processing not enabled"); const body = req.validated as { expected_revision: number; structured_document: import("../../domain/processing/types").StructuredDocument }; if (body.structured_document.documentId !== id(req)) throw new ValidationError("structured_document.documentId must match path documentId"); const nextDocument = new TableNormalizer().normalize({ ...body.structured_document, documentId: id(req), revision: body.expected_revision + 1 }, { force: true }); const result = await processingRepository.updateStructuredDocument(id(req), body.expected_revision, nextDocument); if (result === "NOT_FOUND") throw new NotFoundError("Không tìm thấy nội dung có cấu trúc"); if (result === "CONFLICT") throw new ConflictError("Nội dung đã được chỉnh sửa ở phiên khác; hãy tải lại trước khi lưu"); await processingQueue?.enqueue({ documentId: id(req) }); await service.recordStructuredContentUpdate(id(req), req.currentUser!); res.json({ data: nextDocument }); } catch (e) { next(e); } });
  return router; }
