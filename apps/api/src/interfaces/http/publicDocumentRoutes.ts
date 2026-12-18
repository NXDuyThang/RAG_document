import { Router } from "express";
import type { AuthService } from "../../domain/auth/AuthService";
import type { PublicDocumentShareService } from "../../domain/publicShares/PublicDocumentShareService";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";
import { z } from "zod";

export function createPublicDocumentRouter(auth: AuthService, service: PublicDocumentShareService) {
  const router = Router();
  const logged = authenticate(auth);
  const admin = [logged, requireAdmin(auth)];
  router.get("/public/documents/:shareToken/original", validate("params", schemas.publicShareToken), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { const content = await service.original(req.params.shareToken!); res.setHeader("Cache-Control", "no-store").setHeader("X-Robots-Tag", "noindex, nofollow").setHeader("Referrer-Policy", "no-referrer").setHeader("X-Content-Type-Options", "nosniff").type("application/pdf").send(content); } catch (error) { next(error); }
  });
  const sectionParams = schemas.publicShareToken.extend({ audioId: z.string().uuid(), sectionIndex: z.string().regex(/^\d{1,6}$/u) }).strict();
  router.get("/public/documents/:shareToken/audio/:audioId/sections/:sectionIndex", validate("params", sectionParams), validate("query", z.object({ download: z.enum(["1"]).optional() }).strict()), async (req, res, next) => {
    try {
      const download = req.query.download === "1";
      const section = await service.audioSection(req.params.shareToken!, req.params.audioId!, Number(req.params.sectionIndex), download);
      res.setHeader("Cache-Control", "no-store").setHeader("X-Robots-Tag", "noindex, nofollow").setHeader("Referrer-Policy", "no-referrer").setHeader("X-Content-Type-Options", "nosniff").type(section.contentType);
      if (download) res.setHeader("Content-Disposition", `attachment; filename="audio-${Number(req.params.sectionIndex) + 1}.${section.contentType === "audio/mpeg" ? "mp3" : "wav"}"`);
      res.send(section.content);
    } catch (error) { next(error); }
  });
  router.get("/document-shares", ...admin, validate("query", schemas.emptyQuery), async (req, res, next) => { try { res.setHeader("Cache-Control", "private, no-store").json({ data: await service.list(req.currentUser!) }); } catch (error) { next(error); } });
  router.get("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => { try { res.setHeader("Cache-Control", "private, no-store").json({ data: await service.status(req.params.documentId!, req.currentUser!) }); } catch (error) { next(error); } });
  router.post("/documents/:documentId/public-share", ...admin, validate("query", schemas.emptyQuery), validate("params", schemas.documentId), validate("body", schemas.publicShareOptions), async (req, res, next) => { try { res.setHeader("Cache-Control", "private, no-store").status(201).json({ data: await service.create(req.params.documentId!, req.currentUser!, req.validated as { allow_download: boolean; approve_publication: true; expires_at?: Date }) }); } catch (error) { next(error); } });
  router.delete("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => { try { await service.revoke(req.params.documentId!, req.currentUser!); res.setHeader("Cache-Control", "private, no-store").status(204).send(); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken", validate("params", schemas.publicShareToken), async (req, res, next) => { try { res.setHeader("Cache-Control", "no-store").setHeader("X-Robots-Tag", "noindex, nofollow").setHeader("Referrer-Policy", "no-referrer").json({ data: await service.read(req.params.shareToken!) }); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken/media/:mediaRef", validate("params", schemas.publicShareMedia), async (req, res, next) => { try { const media = await service.media(req.params.shareToken!, req.params.mediaRef!); res.setHeader("Cache-Control", "no-store").setHeader("X-Content-Type-Options", "nosniff").type(media.mimeType).send(media.content); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken/download", validate("params", schemas.publicShareToken), async (req, res, next) => { try { const { document, content } = await service.download(req.params.shareToken!); res.setHeader("Cache-Control", "no-store").type(document.mime_type).setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(document.original_file_name)}`).send(content); } catch (error) { next(error); } });
  return router;
}
