import { Router } from "express";
import rateLimit from "express-rate-limit";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import { AuthService } from "../../domain/auth/AuthService";
import { RagService } from "../../domain/rag/RagService";
import type { RagInput } from "../../domain/rag/types";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createRagRouter(auth: AuthService, service: RagService, limitPerMinute: number): Router {
  const router = Router();
  const logged = authenticate(auth);
  const limiter = rateLimit({ windowMs: 60_000, limit: limitPerMinute, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Too many RAG requests")) });
  router.post("/rag/query", logged, limiter, validate("query", schemas.emptyQuery), validate("body", schemas.ragQuery), async (req, res, next) => {
    try { res.json({ data: await service.query(req.validated as RagInput, req.currentUser!) }); }
    catch (error) { next(error); }
  });
  return router;
}
