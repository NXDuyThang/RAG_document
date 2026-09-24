import type { DocumentRelationDto, RelationType, DocumentDto } from "@document-rag/contracts";

export interface DocumentRelationRecord {
  id: string;
  source_document_id: string;
  target_document_id: string | null;
  target_url: string | null;
  relation_type: RelationType;
  note: string | null;
  target_element_id?: string | null;
  created_by: string;
  created_at: Date;
}

export function toDocumentRelationDto(r: DocumentRelationRecord, targetDocument?: DocumentDto): DocumentRelationDto {
  return {
    id: r.id,
    source_document_id: r.source_document_id,
    target_document_id: r.target_document_id,
    target_url: r.target_url,
    relation_type: r.relation_type,
    note: r.note,
    target_element_id: r.target_element_id ?? null,
    created_by: r.created_by,
    created_at: r.created_at.toISOString(),
    target_document: targetDocument,
  };
}

export interface RelationRepository {
  create(record: Omit<DocumentRelationRecord, "id">): Promise<DocumentRelationRecord>;
  findById(id: string): Promise<DocumentRelationRecord | null>;
  delete(id: string): Promise<boolean>;
  findOutgoing(sourceId: string): Promise<DocumentRelationRecord[]>;
  findIncoming(targetId: string): Promise<DocumentRelationRecord[]>;
  findRelated(documentId: string): Promise<DocumentRelationRecord[]>;
  exists(sourceId: string, targetId: string, type: RelationType): Promise<boolean>;
}
