import { Router } from "express";
import { z } from "zod";
import type { AuthService } from "../../domain/auth/AuthService";
import type { NotificationRepository } from "../../domain/notifications/types";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";

const notificationId = z.string().regex(/^[a-f\d]{24}:(?:UPDATED:0:\d{13}|(SUBMITTED|UPLOADED|REVIEW_REQUESTED|APPROVED|REJECTED|WITHDRAWN|READY|FAILED):\d{1,10}:\d{1,10})$/);
const listQuery = z.strictObject({ page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(50).default(10) });
const readBody = z.strictObject({ ids: z.array(notificationId).min(1).max(50) });

export function createNotificationRouter(auth: AuthService, notifications: NotificationRepository) {
  const router = Router(), logged = authenticate(auth);
  router.get("/notifications", logged, validate("query", listQuery), async (req, res, next) => {
    try {
      const { page, limit } = req.validated as z.infer<typeof listQuery>;
      const { data, total, unread } = await notifications.list(req.currentUser!, page, limit);
      res.setHeader("Cache-Control", "private, no-store").json({ data, meta: { page, limit, total, total_pages: Math.ceil(total / limit), unread } });
    } catch (error) { next(error); }
  });
  router.post("/notifications/read", logged, validate("query", schemas.emptyQuery), validate("body", readBody), async (req, res, next) => {
    try {
      const { ids } = req.validated as z.infer<typeof readBody>;
      await notifications.markRead(req.currentUser!, [...new Set(ids)]);
      res.setHeader("Cache-Control", "private, no-store").status(204).end();
    } catch (error) { next(error); }
  });
  return router;
}
