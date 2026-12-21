import { z } from "zod";
import { Router } from "express";
import { getRequestId } from "../../common/middleware/requestLogger";
import { AuthService } from "../../domain/auth/AuthService";
import { HistoryService } from "../../domain/history/HistoryService";
import type { ChatListQuery, FeedbackInput, MetricsPeriodDays } from "../../domain/history/types";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";

export function createHistoryRouter(auth: AuthService, service: HistoryService): Router {
  const router = Router();
  const logged = authenticate(auth);
  const change = z.strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    pinned: z.boolean().optional(),
    deleted: z.boolean().optional(),
  }).refine(value => Object.keys(value).length === 1);
  router.patch("/chat-sessions/:id", logged, validate("params", z.strictObject({ id: z.string().trim().min(1).max(100) })),
    validate("body", change), async (req, res, next) => {
      try {
        await service.changeSession(String(req.params.id).trim(), req.validated as z.infer<typeof change>, req.currentUser!);
        res.status(204).end();
      } catch (error) { next(error); }
    });
  router.get("/chat-sessions", logged, validate("query", schemas.listChats.extend({ q: z.string().trim().max(120).optional() })), async (req, res, next) => {
    try {
      const query = req.validated as ChatListQuery;
      const result = await service.listSessions(query, req.currentUser!, getRequestId(req));
      res.set("Cache-Control", "no-store").json({ data: result.sessions, meta: { page: query.page, limit: query.limit, total: result.total, total_pages: Math.ceil(result.total / query.limit) } });
    } catch (error) { next(error); }
  });
  router.get("/chats", logged, validate("query", schemas.listChats), async (req, res, next) => {
    try {
      const query = req.validated as ChatListQuery;
      const result = await service.list(query, req.currentUser!, getRequestId(req));
      res.set("Cache-Control", "no-store").json({ data: result.chats, meta: { page: query.page, limit: query.limit, total: result.total, total_pages: Math.ceil(result.total / query.limit) } });
    } catch (error) { next(error); }
  });
  router.get("/chats/:chatId", logged, validate("params", schemas.chatId), async (req, res, next) => {
    try { res.json({ data: await service.get((req.validated as { chatId: string }).chatId, req.currentUser!, getRequestId(req)) }); }
    catch (error) { next(error); }
  });
  router.post("/feedback", logged, validate("body", schemas.feedback), async (req, res, next) => {
    try { res.json({ data: await service.upsertFeedback(req.validated as FeedbackInput, req.currentUser!) }); }
    catch (error) { next(error); }
  });
  router.get("/admin/metrics", logged, requireAdmin(auth), validate("query", schemas.adminMetrics), async (req, res, next) => {
    try { res.set("Cache-Control", "no-store").json({ data: await service.adminMetrics(req.currentUser!, (req.validated as { days: MetricsPeriodDays }).days) }); }
    catch (error) { next(error); }
  });
  return router;
}
