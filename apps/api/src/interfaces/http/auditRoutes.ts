import { Router } from "express";
import { z } from "zod";
import type { AuthService } from "../../domain/auth/AuthService";
import type { AuditRepository, UserRepository } from "../../domain/auth/types";
import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import { authenticate, requireAdmin } from "./authMiddleware";
import { validate } from "./validation";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const auditQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(500).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/).optional(), outcome: z.enum(["SUCCESS", "FAILURE"]).optional(),
  actor_user_id: objectId.optional(), resource_id: objectId.optional(), resource_type: z.string().regex(/^[a-z][a-z0-9_]{0,49}$/).optional(),
  actor_query: z.string().trim().min(1).max(120).optional(), resource_query: z.string().trim().min(1).max(120).optional(),
  from: z.iso.datetime().optional(), to: z.iso.datetime().optional(),
}).refine(f => !f.from || !f.to || new Date(f.from).getTime() <= new Date(f.to).getTime(), { message: "Ngày bắt đầu phải trước ngày kết thúc", path: ["to"] });

export function createAuditRouter(auth: AuthService, audits: AuditRepository, users: UserRepository) {
  const router = Router();
  router.get("/audit-logs", authenticate(auth), requireAdmin(auth), validate("query", auditQuery), async (req, res, next) => {
    try {
      if (!audits.list) throw new DependencyUnavailableError("Nhật ký hoạt động chưa được bật");
      const filter = req.validated as z.infer<typeof auditQuery>, result = await audits.list(filter);
      const names = new Map(await Promise.all([...new Set(result.entries.map(e => e.actor_user_id).filter((id): id is string => Boolean(id)))].map(async id => [id, (await users.findById(id))?.display_name ?? null] as const)));
      // Recheck privilege after asynchronous reads; a revoked admin gets no snapshot.
      const current = await auth.authenticate(req.header("authorization")!.slice(7)); auth.requireAdmin(current);
      const data = result.entries.map(entry => ({ id: entry.id, action: entry.action, outcome: entry.outcome, actor_user_id: entry.actor_user_id ?? null, actor_name: entry.actor_user_id ? names.get(entry.actor_user_id) ?? null : null, actor_username: entry.actor_username ?? null, resource_type: entry.resource_type, resource_id: entry.resource_id ?? null, resource_name: entry.resource_name ?? null, resource_code: entry.resource_code ?? null, request_id: entry.request_id, created_at: entry.created_at.toISOString() }));
      res.setHeader("Cache-Control", "private, no-store").json({ data, meta: { page: filter.page, limit: filter.limit, total: result.total, total_pages: Math.ceil(result.total / filter.limit) } });
    } catch (error) { next(error); }
  });
  return router;
}
