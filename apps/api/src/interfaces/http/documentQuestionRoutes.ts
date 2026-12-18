import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { AuthService } from "../../domain/auth/AuthService";
import type { DocumentQuestionSuggestions } from "../../domain/rag/DocumentQuestionSuggestions";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createDocumentQuestionRouter(auth: AuthService, service: DocumentQuestionSuggestions, limit: number) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 60_000, limit, standardHeaders: true, legacyHeaders: false, keyGenerator: req => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Bạn đã mở gợi ý nhiều lần. Hãy thử lại sau.")) });
  router.post("/documents/:documentId/question-suggestions", authenticate(auth), limiter, validate("params", schemas.documentId), validate("query", schemas.emptyQuery), validate("body", schemas.emptyQuery), async (req, res, next) => {
    try { res.setHeader("Cache-Control", "private, no-store").json({ data: await service.suggest((req.params as { documentId: string }).documentId, req.currentUser!) }); }
    catch (error) { next(error); }
  });
  return router;
}
