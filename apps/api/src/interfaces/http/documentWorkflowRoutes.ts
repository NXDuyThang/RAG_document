import { Router, type RequestHandler, type Request } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { AuthService } from "../../domain/auth/AuthService";
import type { AuditRepository } from "../../domain/auth/types";
import type { DocumentWorkflows } from "../../infrastructure/mongodb/documentWorkflows";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";

const page = z.coerce.number().int().min(1).max(10000).default(1);
const queue = z.strictObject({ page, reason: z.enum(["WRONG_SOURCE","MISSING_INFORMATION","IRRELEVANT","OTHER"]).optional(),
  reviewed: z.enum(["true","false"]).transform(v => v === "true").optional() });
const review = z.strictObject({ reviewed: z.boolean(), updated_at: z.iso.datetime() });
const run = (handler: (req: Request) => Promise<unknown>): RequestHandler => async (req, res, next) => {
  try { res.setHeader("Cache-Control", "private, no-store").json({ data: await handler(req) }); }
  catch (error) { next(error); }
};
export function documentWorkflowRoutes(auth: AuthService, store: DocumentWorkflows, audits: AuditRepository) {
  const router = Router(), logged = authenticate(auth), admin = [logged, requireAdmin(auth)];
  const document = [validate("query", schemas.emptyQuery), validate("params", schemas.documentId)];
  router.get("/admin/trash", ...admin, validate("query", z.strictObject({ page })), run(req => store.trashList((req.validated as {page:number}).page)));
  router.delete("/admin/trash/:documentId", ...admin, ...document,
    validate("body", z.strictObject({ deleted_at: z.iso.datetime() })), run(async req => {
      const id = String(req.params.documentId), actor = req.currentUser!;
      await store.purge(id, actor, new Date((req.validated as { deleted_at: string }).deleted_at));
      await audits.write({ actor_user_id: actor.id, action: "DOCUMENT_DELETED", resource_type: "DOCUMENT",
        resource_id: id, request_id: randomUUID(), outcome: "SUCCESS", created_at: new Date() });
      return { success: true };
    }));
  for (const action of ["trash", "restore"]) {
    router.post("/documents/:documentId/" + action, ...admin, ...document, validate("body", z.strictObject({}).optional()), run(async req => {
      const id = String(req.params.documentId), actor = req.currentUser!;
      await store.move(id, actor, action === "restore");
      await audits.write({ actor_user_id: actor.id, action: action === "restore" ? "DOCUMENT_RESTORED" : "DOCUMENT_TRASHED",
        resource_type: "DOCUMENT", resource_id: id, request_id: randomUUID(), outcome: "SUCCESS", created_at: new Date() });
      return { success: true };
    }));
  }
  router.get("/documents/:documentId/follow", logged, ...document, run(async req => ({
    following: await store.follow(String(req.params.documentId), req.currentUser!)
  })));
  router.put("/documents/:documentId/follow", logged, ...document, validate("body", z.strictObject({ following: z.boolean() })), run(async req => ({
    following: await store.follow(String(req.params.documentId), req.currentUser!, (req.validated as {following:boolean}).following)
  })));
  router.get("/admin/feedback", ...admin, validate("query", queue), run(req => {
    const q = req.validated as z.infer<typeof queue>;
    return store.feedback(q.page, q.reason, q.reviewed);
  }));
  router.patch("/admin/feedback/:feedbackId", ...admin, validate("query", schemas.emptyQuery),
    validate("params", z.strictObject({ feedbackId: z.string().regex(/^[a-f0-9]{24}$/i) })), validate("body", review), run(async req => {
      const input = req.validated as z.infer<typeof review>;
      await store.review(String(req.params.feedbackId), req.currentUser!, input.updated_at, input.reviewed);
      return { reviewed: input.reviewed };
    }));
  return router;
}
