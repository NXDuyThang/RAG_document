import { Router } from "express";
import rateLimit from "express-rate-limit";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import type { AuthService } from "../../domain/auth/AuthService";
import type { DocumentSpeechService } from "../../domain/documents/DocumentSpeechService";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createSpeechRouter(auth: AuthService, speech: DocumentSpeechService, limitPerMinute: number): Router {
  const router = Router();
  const limiter = rateLimit({ windowMs: 60_000, limit: limitPerMinute, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Too many speech requests")) });
  router.get("/speech/voices", authenticate(auth), (_req, res) => { res.setHeader("Cache-Control", "private, no-store").json({ data: speech.listVoices() }); });
  router.post("/documents/:documentId/speech", authenticate(auth), limiter, validate("params", schemas.documentId), (req, _res, next) => { req.params = req.validated as { documentId: string }; next(); }, validate("body", schemas.documentSpeech), async (req, res, next) => {
    try {
      const body = req.validated as { text: string; voice_id?: string };
      const result = await speech.synthesize(req.params.documentId!, body.text, req.currentUser!, body.voice_id);
      res.setHeader("Cache-Control", "private, no-store").json({ data: { audio_base64: result.audioBase64, content_type: result.contentType, alignment: result.alignment, model: result.model, voice_id: result.voiceId } });
    } catch (error) { next(error); }
  });
  return router;
}
