
import { RelationService } from "../../src/domain/relations/RelationService";
import type { RelationRepository, DocumentRelationRecord } from "../../src/domain/relations/types";
import type { DocumentService } from "../../src/domain/documents/DocumentService";
import type { RelationType } from "@document-rag/contracts";

class MockRelationRepository implements RelationRepository {
  relations: DocumentRelationRecord[] = [];
  idCounter = 1;

  async create(record: Omit<DocumentRelationRecord, "id">) {
    const d = { ...record, id: String(this.idCounter++) };
    this.relations.push(d);
    return d;
  }
  async findById(id: string) { return this.relations.find(r => r.id === id) || null; }
  async delete(id: string) {
    const idx = this.relations.findIndex(r => r.id === id);
    if (idx < 0) return false;
    this.relations.splice(idx, 1);
    return true;
  }
  async findOutgoing(sourceId: string) { return this.relations.filter(r => r.source_document_id === sourceId); }
  async findIncoming(targetId: string) { return this.relations.filter(r => r.target_document_id === targetId); }
  async findRelated(documentId: string) { return this.relations.filter(r => r.relation_type === "RELATED" && (r.source_document_id === documentId || r.target_document_id === documentId)); }
  async exists(sourceId: string, targetId: string, type: RelationType) { return this.relations.some(r => r.source_document_id === sourceId && r.target_document_id === targetId && r.relation_type === type); }
}

const mockActor = { id: "u1", role: "ADMIN" } as any;

describe("RelationService", () => {
  let repo: MockRelationRepository;
  let docService: any;
  let service: RelationService;

  beforeEach(() => {
    repo = new MockRelationRepository();
    docService = {
      get: async (id: string) => {
        if (id === "not-found") throw new Error("Not found");
        return { id, status: "READY" };
      }
    };
    docService.assertReadingAccess = docService.get;
    service = new RelationService(repo, docService);
  });

  test("createRelation normalizes RELATED", async () => {
    await service.createRelation("doc-B", { target_document_id: "doc-A", relation_type: "RELATED" }, mockActor);
    expect(repo.relations[0]?.source_document_id).toBe("doc-A");
    expect(repo.relations[0]?.target_document_id).toBe("doc-B");
  });

  test("createRelation cycle check for REPLACES", async () => {
    await service.createRelation("doc-A", { target_document_id: "doc-B", relation_type: "REPLACES" }, mockActor);
    await service.createRelation("doc-B", { target_document_id: "doc-C", relation_type: "REPLACES" }, mockActor);
    
    await expect(
      service.createRelation("doc-C", { target_document_id: "doc-A", relation_type: "REPLACES" }, mockActor)
    ).rejects.toThrow("Cycle detected in REPLACES relation");
  });

  test("listRelations includes related and outgoing correctly", async () => {
    await service.createRelation("doc-A", { target_document_id: "doc-B", relation_type: "REFERENCES" }, mockActor);
    await service.createRelation("doc-A", { target_document_id: "doc-C", relation_type: "RELATED" }, mockActor);

    const outgoing = await service.listRelations("doc-A", "OUTGOING", mockActor);
    expect(outgoing).toHaveLength(2);

    const incomingC = await service.listRelations("doc-C", "INCOMING", mockActor);
    expect(incomingC).toHaveLength(1); // RELATED shows up
  });

  test("requires READY documents", async () => {
    docService.get = async (id: string) => { return { id, status: "PENDING" }; };
    await expect(
      service.createRelation("doc-A", { target_document_id: "doc-B", relation_type: "ATTACHMENT" }, mockActor)
    ).rejects.toThrow("READY state");
  });

  test("requires ADMIN role to create/delete", async () => {
    const user = { id: "u2", role: "USER" } as any;
    await expect(
      service.createRelation("doc-A", { target_document_id: "doc-B", relation_type: "ATTACHMENT" }, user)
    ).rejects.toThrow();

    await repo.create({ source_document_id: "A", target_document_id: "B", target_url: null, relation_type: "ATTACHMENT", created_by: "u1", note: null, created_at: new Date() });
    await expect(service.deleteRelation("1", user)).rejects.toThrow();
  });
});
