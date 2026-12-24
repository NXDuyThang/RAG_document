import crypto from "crypto";
import { ForbiddenError } from "../../common/errors/httpErrors";
import { NotFoundError, ValidationError } from "../../common/errors/AppError";
import type { UserRecord, AuditRepository } from "../auth/types";
import type { DocumentRelationRecord, RelationRepository } from "./types";
import type { DocumentRecord } from "../documents/types";
import { DocumentService } from "../documents/DocumentService";
import type { RelationType } from "@document-rag/contracts";

export interface CreateRelationInput {
  target_document_id?: string | null;
  target_url?: string | null;
  relation_type: RelationType;
  note?: string;
  target_element_id?: string | null;
}

export class RelationService {
  constructor(
    private readonly repo: RelationRepository,
    private readonly documents: DocumentService,
    private readonly audits?: AuditRepository
  ) {}

  private async audit(action: string, actor: UserRecord, relationId: string, sourceId: string, targetId: string, type: RelationType) {
    await this.audits?.write({
      actor_user_id: actor.id,
      action,
      resource_type: "DOCUMENT_RELATION",
      resource_id: relationId,
      request_id: crypto.randomUUID(),
      outcome: "SUCCESS",
      metadata: { source_document_id: sourceId, target_document_id: targetId, relation_type: type },
      created_at: new Date(),
    });
  }

  async createRelation(sourceId: string, input: CreateRelationInput, actor: UserRecord): Promise<DocumentRelationRecord> {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    const hasDocumentTarget = Boolean(input.target_document_id);
    const hasUrlTarget = Boolean(input.target_url);
    if (hasDocumentTarget === hasUrlTarget) throw new ValidationError("Exactly one relation target is required");
    if (sourceId === input.target_document_id) throw new ValidationError("Source and target documents must be different");

    const sourceDoc = await this.documents.get(sourceId, actor);
    if (sourceDoc.status !== "READY") throw new ValidationError("Source document must be in READY state");

    if (input.target_document_id) {
      const targetDoc = await this.documents.get(input.target_document_id, actor);
      if (targetDoc.status !== "READY") throw new ValidationError("Target document must be in READY state");
    }

    let actualSource = sourceId;
    let actualTarget = input.target_document_id ?? null;
    const targetUrl = input.target_url ? new URL(input.target_url).toString() : null;

    if (input.relation_type === "RELATED" && actualTarget) {
      if (sourceId > actualTarget) {
        actualSource = actualTarget;
        actualTarget = sourceId;
      }
    } else if (input.relation_type === "REPLACES" && actualTarget) {
      await this.checkReplacesCycle(actualSource, actualTarget);
    }

    const note = input.note ? input.note.trim() : null;

    const created = await this.repo.create({
      source_document_id: actualSource,
      target_document_id: actualTarget,
      target_url: targetUrl,
      relation_type: input.relation_type,
      note,
      target_element_id: input.target_element_id?.trim() || null,
      created_by: actor.id,
      created_at: new Date(),
    });

    await this.audit("DOCUMENT_RELATION_CREATED", actor, created.id, sourceId, actualTarget ?? targetUrl!, input.relation_type);
    return created;
  }

  private async checkReplacesCycle(sourceId: string, targetId: string) {
    const visited = new Set<string>();
    let current = targetId;

    while (current) {
      if (current === sourceId) {
        throw new ValidationError("Cycle detected in REPLACES relation");
      }
      visited.add(current);
      
      const outgoing = await this.repo.findOutgoing(current);
      const replacedBy = outgoing.find(r => r.relation_type === "REPLACES");
      
      if (replacedBy?.target_document_id) {
        current = replacedBy.target_document_id;
        if (visited.has(current)) break;
      } else {
        break;
      }
    }
  }

  async listRelations(documentId: string, direction: "OUTGOING" | "INCOMING" | "BOTH", actor: UserRecord) {
    await this.documents.assertReadingAccess(documentId, actor);

    const relations: DocumentRelationRecord[] = [];

    if (direction === "OUTGOING" || direction === "BOTH") {
      relations.push(...await this.repo.findOutgoing(documentId));
      const related = await this.repo.findRelated(documentId);
      for (const r of related) {
        if (!relations.find(x => x.id === r.id)) relations.push(r);
      }
    }

    if (direction === "INCOMING" || direction === "BOTH") {
      relations.push(...await this.repo.findIncoming(documentId));
      if (direction === "INCOMING") {
        const related = await this.repo.findRelated(documentId);
        for (const r of related) {
          if (!relations.find(x => x.id === r.id)) relations.push(r);
        }
      }
    }

    const uniqueRelations = Array.from(new Map(relations.map(r => [r.id, r])).values());
    const validRelations: { relation: DocumentRelationRecord; targetDocument: DocumentRecord | null; targetAccessDenied?: boolean }[] = [];

    for (const r of uniqueRelations) {
      const otherDocId = r.source_document_id === documentId ? r.target_document_id : r.source_document_id;

      if (!otherDocId) {
        validRelations.push({ relation: r, targetDocument: null });
        continue;
      }
      
      try {
        const otherDoc = await this.documents.assertReadingAccess(otherDocId, actor);
        validRelations.push({ relation: r, targetDocument: otherDoc });
      } catch (error) {
        if (!(error instanceof NotFoundError)) throw error;
        if (actor.role !== "ADMIN") continue;
        validRelations.push({ relation: { ...r, source_document_id: r.source_document_id === documentId ? documentId : "", target_document_id: null, note: null, target_element_id: null }, targetDocument: null, targetAccessDenied: true });
      }
    }

    await this.documents.assertReadingAccess(documentId, actor);
    return validRelations;
  }

  async deleteRelation(id: string, actor: UserRecord) {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    const relation = await this.repo.findById(id);
    if (!relation) throw new NotFoundError("Relation not found");

    await this.repo.delete(id);
    await this.audit("DOCUMENT_RELATION_DELETED", actor, id, relation.source_document_id, relation.target_document_id ?? relation.target_url!, relation.relation_type);
    return relation;
  }
}
