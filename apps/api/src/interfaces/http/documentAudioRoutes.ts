import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { AuthService } from "../../domain/auth/AuthService";
import type { DocumentAudioService } from "../../domain/documentAudio/DocumentAudioService";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";

export const audioSectionParams = z.object({ documentId: z.string().regex(/^[a-f\d]{24}$/i), audioId: z.string().uuid(), sectionIndex: z.string().regex(/^\d{1,6}$/u) }).strict();
const audioOptions = z.object({ voice_id: z.string().trim().min(1).max(128).optional(), regenerate: z.boolean().default(false) }).strict();

export function createDocumentAudioRouter(auth: AuthService, audio: DocumentAudioService, limitPerMinute: number) {
  const router = Router();
  router.use("/documents/:documentId/audio", authenticate(auth));
  const limiter = rateLimit({ windowMs: 60_000, limit: limitPerMinute, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Quá nhiều yêu cầu tạo âm thanh")) });
  router.get("/documents/:documentId/audio", validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { res.setHeader("Cache-Control", "private, no-store").json({ data: await audio.status(req.params.documentId!, req.currentUser!) }); } catch (error) { next(error); }
  });
  router.post("/documents/:documentId/audio", limiter, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), validate("body", audioOptions), async (req, res, next) => {
    try { const result = await audio.generate(req.params.documentId!, req.currentUser!, req.validated as { voice_id?: string; regenerate?: boolean }); res.status(result.status === "READY" ? 200 : 202).setHeader("Cache-Control", "private, no-store").json({ data: result }); } catch (error) { next(error); }
  });
  router.delete("/documents/:documentId/audio", validate("params", schemas.documentId), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { await audio.remove(req.params.documentId!, req.currentUser!); res.status(204).send(); } catch (error) { next(error); }
  });
  router.delete("/documents/:documentId/audio/:audioId", validate("params", audioSectionParams.omit({ sectionIndex: true })), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { await audio.removeVersion(req.params.documentId!, req.params.audioId!, req.currentUser!); res.status(204).send(); } catch (error) { next(error); }
  });
  router.get("/documents/:documentId/audio/:audioId/sections/:sectionIndex", validate("params", audioSectionParams), validate("query", schemas.emptyQuery), async (req, res, next) => {
    try { const section = await audio.section(req.params.documentId!, req.params.audioId!, Number(req.params.sectionIndex), req.currentUser!); res.setHeader("Cache-Control", "private, no-store").setHeader("X-Content-Type-Options", "nosniff").type(section.contentType).send(section.content); } catch (error) { next(error); }
  });
  return router;
}
