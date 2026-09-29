import { Router } from "express";
import type { AuthService } from "../../domain/auth/AuthService";
import type { PublicDocumentShareService } from "../../domain/publicShares/PublicDocumentShareService";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createPublicDocumentRouter(auth: AuthService, service: PublicDocumentShareService) {
  const router = Router();
  const admin = [authenticate(auth), requireAdmin(auth)];
  router.get("/document-shares", authenticate(auth), validate("query", schemas.emptyQuery), async (req, res, next) => { try { res.json({ data: await service.list(req.currentUser!) }); } catch (error) { next(error); } });
  router.get("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { res.json({ data: await service.status(req.params.documentId!, req.currentUser!) }); } catch (error) { next(error); } });
  router.post("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), validate("body", schemas.publicShareOptions), async (req, res, next) => { try { res.status(201).json({ data: await service.create(req.params.documentId!, req.currentUser!, req.validated as { allow_download: boolean; expires_at?: Date }) }); } catch (error) { next(error); } });
  router.delete("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { await service.revoke(req.params.documentId!, req.currentUser!); res.status(204).send(); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken", validate("params", schemas.publicShareToken), async (req, res, next) => { try { res.setHeader("Cache-Control", "no-store").setHeader("X-Robots-Tag", "noindex, nofollow").setHeader("Referrer-Policy", "no-referrer").json({ data: await service.read(req.params.shareToken!) }); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken/media/:mediaRef", validate("params", schemas.publicShareMedia), async (req, res, next) => { try { const media = await service.media(req.params.shareToken!, req.params.mediaRef!); res.setHeader("Cache-Control", "no-store").setHeader("X-Content-Type-Options", "nosniff").type(media.mimeType).send(media.content); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken/download", validate("params", schemas.publicShareToken), async (req, res, next) => { try { const { document, content } = await service.download(req.params.shareToken!); res.setHeader("Cache-Control", "no-store").type(document.mime_type).setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(document.original_file_name)}`).send(content); } catch (error) { next(error); } });
  return router;
}
