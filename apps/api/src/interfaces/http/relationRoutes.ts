import { Router } from "express";
import { z } from "zod";
import { RelationService } from "../../domain/relations/RelationService";
import { authenticate } from "./authMiddleware";
import type { AuthService } from "../../domain/auth/AuthService";
import { validate, schemas, createRelationSchema, listRelationsQuerySchema } from "./validation";

export function createRelationRouter(auth: AuthService, relations: RelationService): Router {
  const router = Router();

  router.post("/documents/:documentId/relations", authenticate(auth), validate("params", schemas.documentId), validate("body", createRelationSchema), async (req, res, next) => {
    try {
      const actor = req.currentUser!;
      const documentId = (req.validated as any).documentId || req.params.documentId;
      // I should access req.body for createRelationSchema since validate sets req.validated but also it's in req.body
      const result = await relations.createRelation(documentId, req.body, actor);
      res.status(201).json({ data: result });
    } catch (e) {
      next(e);
    }
  });

  router.get("/documents/:documentId/relations", authenticate(auth), validate("params", schemas.documentId), validate("query", listRelationsQuerySchema), async (req, res, next) => {
    try {
      const actor = req.currentUser!;
      const documentId = req.params.documentId!;
      const direction = (req.query.direction as any) || "BOTH";
      const result = await relations.listRelations(documentId, direction, actor);
      res.setHeader("Cache-Control", "private, no-store").json({ data: result.map(({ targetDocument, ...entry }) => ({
        ...entry,
        targetDocument: targetDocument ? {
          id: targetDocument.id,
          title: targetDocument.title,
          document_code: targetDocument.document_code ?? null,
          description: targetDocument.description ?? null,
        } : null,
      })) });
    } catch (e) {
      next(e);
    }
  });

  router.delete("/document-relations/:relationId", authenticate(auth), validate("params", z.object({ relationId: z.string() })), async (req, res, next) => {
    try {
      const actor = req.currentUser!;
      const relationId = req.params.relationId!;
      await relations.deleteRelation(relationId, actor);
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
}
