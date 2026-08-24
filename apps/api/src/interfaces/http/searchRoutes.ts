import { Router } from "express";
import rateLimit from "express-rate-limit";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import { AuthService } from "../../domain/auth/AuthService";
import { SearchService } from "../../domain/search/SearchService";
import type { SearchInput } from "../../domain/search/types";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createSearchRouter(auth: AuthService, service: SearchService, limitPerMinute: number): Router {
  const router = Router();
  const logged = authenticate(auth);
  const limiter = rateLimit({ windowMs: 60_000, limit: limitPerMinute, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Too many search requests")) });
  router.get("/search", logged, limiter, validate("query", schemas.search), async (req, res, next) => {
    try {
      const input = req.validated as SearchInput;
      const result = await service.search(input, req.currentUser!);
      res.json({
        data: result.results,
        meta: {
          page: input.page,
          limit: input.limit,
          total: result.total,
          total_matches: result.total,
          total_documents: result.totalDocuments,
          total_occurrences: result.totalOccurrences,
          total_pages: Math.ceil(result.total / input.limit),
        },
      });
    } catch (error) { next(error); }
  });
  return router;
}
