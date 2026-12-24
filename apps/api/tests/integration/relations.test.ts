import request from "supertest";
import { createApp } from "../../src/app";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";
import { sign } from "jsonwebtoken";
import type { RelationRepository, DocumentRelationRecord } from "../../src/domain/relations/types";
import type { RelationType } from "@document-rag/contracts";
import { ConflictError } from "../../src/common/errors/httpErrors";

class InMemoryRelations implements RelationRepository {
  relations: DocumentRelationRecord[] = [];
  idCounter = 1;
  async create(record: Omit<DocumentRelationRecord, "id">) {
    if (this.relations.some((relation) => relation.source_document_id === record.source_document_id
      && relation.target_document_id === record.target_document_id
      && relation.target_url === record.target_url
      && relation.relation_type === record.relation_type)) {
      throw new ConflictError("Relation already exists");
    }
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

describe("Document Relations Integration", () => {
  let app: any;
  let adminToken: string;
  let userToken: string;
  let adminId = "64a000000000000000000001";
  let userId = "64a000000000000000000002";
  let doc1Id = "64b000000000000000000001";
  let doc2Id = "64b000000000000000000002";
  const nonReadyTargets = [
    { id: "64b000000000000000000003", status: "PENDING" },
    { id: "64b000000000000000000004", status: "PROCESSING" },
    { id: "64b000000000000000000005", status: "FAILED" },
  ];
  let relationsRepo: InMemoryRelations;

  beforeAll(async () => {
    const users = new InMemoryUsers([
      { id: adminId, username: "reladmin", role: "ADMIN", status: "ACTIVE", token_version: 0 } as any,
      { id: userId, username: "reluser", role: "USER", status: "ACTIVE", token_version: 0 } as any
    ]);
    const documents = {
      findById: async (id: string) => {
        if (id === doc1Id || id === doc2Id) {
          return { id, title: "Fixture document", status: "READY", access_level: "PUBLIC", storage_key: "private-fixture-key" };
        }
        const nonReadyTarget = nonReadyTargets.find(document => document.id === id);
        if (nonReadyTarget) return { ...nonReadyTarget, access_level: "PUBLIC" };
        return null;
      },
      ensureIndexes: async () => {}
    } as any;

    relationsRepo = new InMemoryRelations();

    app = createApp({
      users,
      departments: new InMemoryDepartments([]),
      audits: new InMemoryAudits(),
      masterData: new InMemoryMasterData(),
      documents,
      relations: relationsRepo,
      storage: {} as any,
      jwtSecret: "secret"
    });

    adminToken = sign({ sub: adminId, role: "ADMIN", type: "access", token_version: 0 }, "secret", { expiresIn: "1h" });
    userToken = sign({ sub: userId, role: "USER", type: "access", token_version: 0 }, "secret", { expiresIn: "1h" });
  });

  let relationId: string;
  let externalRelationId: string;

  test.each(nonReadyTargets)("rejects a $status target even when its ID is submitted directly", async (target) => {
    const before = relationsRepo.relations.length;
    const res = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${adminToken}`)
      .send({ target_document_id: target.id, relation_type: "REFERENCES" });
    expect(res.status).toBe(400);
    expect(relationsRepo.relations).toHaveLength(before);
  });

  test("rejects unauthenticated relation creation", async () => {
    const res = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .send({ target_url: "https://example.com/document", relation_type: "REFERENCES" });
    expect(res.status).toBe(401);
  });

  test.each([
    [{ target_url: "file:///etc/passwd", relation_type: "REFERENCES" }],
    [{ target_document_id: doc2Id, target_url: "https://example.com/document", relation_type: "REFERENCES" }],
    [{ relation_type: "REFERENCES" }]
  ])("rejects an invalid external relation payload", async (payload) => {
    const res = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(res.status).toBe(400);
  });

  test("returns not found when the source document does not exist", async () => {
    const res = await request(app)
      .post("/api/v1/documents/64b000000000000000000099/relations")
      .set("authorization", `Bearer ${adminToken}`)
      .send({ target_url: "https://example.com/document", relation_type: "REFERENCES" });
    expect(res.status).toBe(404);
  });

  test("Admin can create relation", async () => {
    const res = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${adminToken}`)
      .send({ target_document_id: doc2Id, relation_type: "REFERENCES", note: "Test" });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeDefined();
    relationId = res.body.data.id;
  });

  test("User cannot create relation", async () => {
    const res = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${userToken}`)
      .send({ target_document_id: doc2Id, relation_type: "RELATED" });
    expect(res.status).toBe(403);
  });

  test("Any user can list relations", async () => {
    const res = await request(app)
      .get(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].relation.relation_type).toBe("REFERENCES");
    expect(res.body.data[0].targetDocument).toEqual({
      id: doc2Id, title: "Fixture document", document_code: null, description: null,
    });
  });

  test("Admin can delete relation", async () => {
    const res = await request(app)
      .delete(`/api/v1/document-relations/${relationId}`)
      .set("authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(204);

    const listRes = await request(app)
      .get(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${adminToken}`);
    expect(listRes.body.data).toHaveLength(0);
  });

  test("Admin can create and users can list an external relation", async () => {
    const payload = { target_url: "https://example.com/policies/handbook.pdf", relation_type: "REFERENCES", note: "Sổ tay công khai" };
    const createRes = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${adminToken}`)
      .send(payload);
    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({ target_document_id: null, target_url: payload.target_url });
    externalRelationId = createRes.body.data.id;

    const listRes = await request(app)
      .get(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${userToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data[0]).toMatchObject({ relation: { target_document_id: null, target_url: payload.target_url }, targetDocument: null });
  });

  test("rejects a duplicate external relation", async () => {
    const res = await request(app)
      .post(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${adminToken}`)
      .send({ target_url: "https://example.com/policies/handbook.pdf", relation_type: "REFERENCES", note: "Trùng" });
    expect(res.status).toBe(409);
  });

  test("Admin can delete an external relation", async () => {
    const deleteRes = await request(app)
      .delete(`/api/v1/document-relations/${externalRelationId}`)
      .set("authorization", `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(204);

    const listRes = await request(app)
      .get(`/api/v1/documents/${doc1Id}/relations`)
      .set("authorization", `Bearer ${userToken}`);
    expect(listRes.body.data).toHaveLength(0);
  });
});
