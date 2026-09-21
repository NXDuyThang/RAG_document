import { Router } from "express";
import type { AuthService } from "../../domain/auth/AuthService";
import type { PublicDocumentShareService } from "../../domain/publicShares/PublicDocumentShareService";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createPublicDocumentRouter(auth: AuthService, service: PublicDocumentShareService) {
  const router = Router();
  const admin = [authenticate(auth), requireAdmin(auth)];
  router.get("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { res.json({ data: await service.status(req.params.documentId!, req.currentUser!) }); } catch (error) { next(error); } });
  router.post("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { res.status(201).json({ data: await service.create(req.params.documentId!, req.currentUser!) }); } catch (error) { next(error); } });
  router.delete("/documents/:documentId/public-share", ...admin, validate("params", schemas.documentId), async (req, res, next) => { try { await service.revoke(req.params.documentId!, req.currentUser!); res.status(204).send(); } catch (error) { next(error); } });
  router.get("/public/documents/:shareToken", validate("params", schemas.publicShareToken), async (req, res, next) => { try { res.setHeader("Cache-Control", "no-store").setHeader("X-Robots-Tag", "noindex, nofollow").setHeader("Referrer-Policy", "no-referrer").json({ data: await service.read(req.params.shareToken!) }); } catch (error) { next(error); } });
  return router;
}
