import bcrypt from "bcrypt";
import request from "supertest";
import { ObjectId } from "mongodb";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import type { DocumentListFilter, DocumentRecord, DocumentRepository } from "../../src/domain/documents/types";
import type { ProcessingRepository } from "../../src/domain/processing/types";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository } from "../../src/domain/publicShares/types";
import type { DocumentRelationRecord, RelationRepository } from "../../src/domain/relations/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

class Documents implements DocumentRepository {
  constructor(public records: DocumentRecord[]) {}
  async ensureIndexes() {}
  async list(_filter: DocumentListFilter, _access: Record<string, unknown>) { return { documents: [], total: 0 }; }
  async findById(id: string) { return this.records.find((document) => document.id === id) ?? null; }
  async findByCode(code: string) { return this.records.find((document) => document.document_code === code) ?? null; }
  async create(record: Omit<DocumentRecord, "id">) { const created = { ...record, id: new ObjectId().toHexString() }; this.records.push(created); return created; }
  async update(id: string, values: Partial<DocumentRecord>) { const document = await this.findById(id); return document ? Object.assign(document, values) : null; }
  async softDelete() { return null; }
  async retryFailed() { return null; }
  async completeCleanup() {}
  async failCleanup() {}
  async cleanupResources() {}
}

class PublicShares implements PublicDocumentShareRepository {
  records: PublicDocumentShareRecord[] = [];
  async ensureIndexes() {}
  async findActiveByDocumentId(documentId: string) { return this.records.find((share) => share.document_id === documentId && share.active) ?? null; }
  async findActiveByTokenHash(tokenHash: string) { return this.records.find((share) => share.token_hash === tokenHash && share.active) ?? null; }
  async findByCodeOrTokenHash(code: string, tokenHash: string) { return this.records.find((share) => share.short_code === code || share.token_hash === tokenHash) ?? null; }
  async listRecent(limit: number, createdBy?: string) { return this.records.filter((share) => !createdBy || share.created_by === createdBy).slice().sort((a, b) => b.created_at.getTime() - a.created_at.getTime()).slice(0, limit); }
  async createActive(documentId: string, tokenHash: string, shortCode: string, actorId: string, createdAt: Date, allowDownload: boolean, expiresAt?: Date) {
    if (await this.findActiveByDocumentId(documentId)) return null;
    const share = { id: new ObjectId().toHexString(), document_id: documentId, token_hash: tokenHash, short_code: shortCode, active: true, allow_download: allowDownload, expires_at: expiresAt, created_by: actorId, created_at: createdAt };
    this.records.push(share); return share;
  }
  async updateActive(documentId: string, allowDownload: boolean, expiresAt?: Date) { const share = await this.findActiveByDocumentId(documentId); if (!share) return null; share.allow_download = allowDownload; share.expires_at = expiresAt; return share; }
  async revokeActive(documentId: string, actorId: string, revokedAt: Date) { const share = await this.findActiveByDocumentId(documentId); if (!share) return false; share.active = false; share.revoked_by = actorId; share.revoked_at = revokedAt; return true; }
}

class Relations implements RelationRepository {
  records: DocumentRelationRecord[] = [];
  async create(record: Omit<DocumentRelationRecord, "id">) { const created = { ...record, id: new ObjectId().toHexString() }; this.records.push(created); return created; }
  async findById(id: string) { return this.records.find((record) => record.id === id) ?? null; }
  async delete(id: string) { const before = this.records.length; this.records = this.records.filter((record) => record.id !== id); return before !== this.records.length; }
  async findOutgoing(sourceId: string) { return this.records.filter((record) => record.source_document_id === sourceId); }
  async findIncoming(targetId: string) { return this.records.filter((record) => record.target_document_id === targetId); }
  async findRelated(documentId: string) { return this.records.filter((record) => record.relation_type === "RELATED" && (record.source_document_id === documentId || record.target_document_id === documentId)); }
  async exists(sourceId: string, targetId: string, type: DocumentRelationRecord["relation_type"]) { return this.records.some((record) => record.source_document_id === sourceId && record.target_document_id === targetId && record.relation_type === type); }
}

const secret = "public-share-integration-secret-long-enough";
const adminId = "64a000000000000000000001";
const userId = "64a000000000000000000002";
const departmentId = "64b000000000000000000001";
const categoryId = "64c000000000000000000001";

async function fixture() {
  const now = new Date("2026-09-21T08:00:00.000Z");
  const users: UserRecord[] = [
    { id: adminId, username: "admin", password_hash: await bcrypt.hash("AdminPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: userId, username: "user", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User", role: "USER", department_id: departmentId, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const base: DocumentRecord = { id: "64d000000000000000000001", document_code: "QT-01", title: "Quy trình công khai", description: "Bản chỉ đọc", original_file_name: "private.pdf", storage_key: "secret-storage-key", file_type: "PDF", mime_type: "application/pdf", file_size: 999, checksum_sha256: "secret-checksum", category_id: categoryId, department_id: departmentId, access_level: "RESTRICTED", allowed_department_ids: [], allowed_user_ids: [userId], version: "1.0", status: "READY", processing_attempts: 1, chunk_count: 2, created_by: adminId, created_at: now, updated_at: now };
  const pending = { ...base, id: "64d000000000000000000002", title: "Chưa sẵn sàng", status: "PENDING" as const };
  const linked = { ...base, id: "64d000000000000000000003", document_code: "PRIVATE-02", title: "Tài liệu đích riêng tư", description: "Tóm tắt không được rò rỉ", allowed_user_ids: [] };
  const documents = new Documents([base, pending, linked]);
  const shares = new PublicShares();
  const relations = new Relations();
  const audits = new InMemoryAudits();
  const processing = { getRawText: async (documentId: string) => documentId === base.id ? "Nội dung đã được phép công khai." : null, getStructuredDocument: async () => null } as unknown as ProcessingRepository;
  const storage = { save: async () => "unused", read: async () => Buffer.from("original"), delete: async () => undefined };
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentId]), audits, masterData: new InMemoryMasterData([], []), documents, relations, processingRepository: processing, publicDocumentShares: shares, storage, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "admin" | "user") => (await request(app).post("/api/v1/auth/login").send({ username, password: username === "admin" ? "AdminPass123!" : "UserPass123!" })).body.data.access_token as string;
  return { app, documents, shares, relations, audits, ready: base, linked, pending, adminToken: await login("admin"), userToken: await login("user") };
}

describe("public document share", () => {
  let logSpy: jest.SpyInstance;
  beforeEach(() => { logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined); });
  afterEach(() => logSpy.mockRestore());

  it("lets an authorized User publish a READY document and returns a minimal public read-only view", async () => {
    const { app, ready, adminToken, userToken, audits } = await fixture();
    expect((await request(app).post(`/api/v1/documents/${ready.id}/public-share`)).status).toBe(401);
    expect((await request(app).get("/api/v1/document-shares")).status).toBe(401);
    expect((await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`)).body.data).toEqual([]);

    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ allow_download: false });
    expect(created.status).toBe(201);
    expect(created.body.data.short_code).toMatch(/^[A-Za-z0-9_-]{24}$/);
    const personal = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`);
    expect(personal.body.data).toHaveLength(1);
    expect(personal.body.data[0]).toMatchObject({ document_id: ready.id, short_code: created.body.data.short_code });
    const managed = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${adminToken}`);
    expect(managed.status).toBe(200);
    expect(managed.body.data[0]).toMatchObject({ document_id: ready.id, document_title: ready.title, short_code: created.body.data.short_code, state: "ACTIVE", allow_download: false, shared_by: { display_name: "User", username: "user" } });

    const publicView = await request(app).get(`/api/v1/public/documents/${created.body.data.short_code}`);
    expect(publicView.status).toBe(200);
    expect(publicView.headers["cache-control"]).toBe("no-store");
    expect(publicView.headers["x-robots-tag"]).toContain("noindex");
    expect(publicView.headers["referrer-policy"]).toBe("no-referrer");
    expect(publicView.body.data).toEqual({ document_code: "QT-01", title: "Quy trình công khai", description: "Bản chỉ đọc", file_type: "PDF", version: "1.0", updated_at: ready.updated_at.toISOString(), content: "Nội dung đã được phép công khai.", allow_download: false, relations: [], structured: null });
    expect(JSON.stringify(publicView.body)).not.toMatch(/secret-storage-key|secret-checksum|RESTRICTED|64d000000000000000000001/);
    expect((await request(app).get(`/api/v1/public/documents/${created.body.data.short_code}/download`)).status).toBe(403);
    expect(audits.entries.some((entry) => entry.action === "DOCUMENT_PUBLIC_SHARE_CREATED" && entry.actor_user_id === userId)).toBe(true);
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(created.body.data.short_code);
  });

  it("lets Users copy but not modify a link managed by another account", async () => {
    const { app, ready, adminToken, userToken } = await fixture();
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false });
    const status = await request(app).get(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`);
    expect(status.status).toBe(200);
    expect(status.body.data).toMatchObject({ active: true, can_manage: false, short_code: created.body.data.short_code });
    expect((await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ allow_download: true })).status).toBe(403);
    expect((await request(app).delete(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`)).status).toBe(403);
  });

  it("shows regular users only links they created and gives Admin the full list with sharer identity", async () => {
    const { app, ready, linked, shares, adminToken, userToken } = await fixture();
    shares.records.push(
      { id: "share-user", document_id: ready.id, token_hash: "user-hash", short_code: "user-short-code-12345678", active: true, allow_download: false, created_by: userId, created_at: new Date("2026-09-21T09:00:00.000Z") },
      { id: "share-admin", document_id: linked.id, token_hash: "admin-hash", short_code: "admin-short-code-12345678", active: true, allow_download: true, created_by: adminId, created_at: new Date("2026-09-21T10:00:00.000Z") },
    );

    const personal = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`);
    expect(personal.status).toBe(200);
    expect(personal.body.data).toHaveLength(1);
    expect(personal.body.data[0]).toMatchObject({ id: "share-user", document_id: ready.id, short_code: "user-short-code-12345678" });
    expect(personal.body.data[0]).not.toHaveProperty("shared_by");
    expect(JSON.stringify(personal.body)).not.toContain("admin-short-code-12345678");

    const all = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${adminToken}`);
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.data.find((share: { id: string }) => share.id === "share-user")).toMatchObject({ shared_by: { display_name: "User", username: "user" } });
    expect(all.body.data.find((share: { id: string }) => share.id === "share-admin")).toMatchObject({ shared_by: { display_name: "Admin", username: "admin" } });
  });

  it("validates tokens and hides missing or unreadable resources", async () => {
    const { app, linked, adminToken, userToken } = await fixture();
    expect((await request(app).get("/api/v1/public/documents/not-a-token")).status).toBe(400);
    expect((await request(app).get(`/api/v1/public/documents/${"a".repeat(43)}`)).status).toBe(404);
    expect((await request(app).get("/api/v1/documents/64d000000000000000000099/public-share").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/documents/${linked.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ allow_download: false })).status).toBe(404);
  });

  it("rejects non-READY and concurrent duplicate publication", async () => {
    const { app, ready, pending, adminToken } = await fixture();
    expect((await request(app).post(`/api/v1/documents/${pending.id}/public-share`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    const results = await Promise.all([
      request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false }),
      request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false }),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 201]);
  });

  it("revokes immediately and treats repeated revocation as idempotent", async () => {
    const { app, ready, adminToken, audits } = await fixture();
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false });
    const url = `/api/v1/public/documents/${created.body.data.short_code}`;
    expect((await request(app).get(url)).status).toBe(200);
    ready.status = "PENDING";
    expect((await request(app).get(url)).status).toBe(404);
    ready.status = "READY";
    expect((await request(app).get(url)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect((await request(app).get(url)).status).toBe(410);
    expect((await request(app).delete(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect(audits.entries.filter((entry) => entry.action === "DOCUMENT_PUBLIC_SHARE_REVOKED")).toHaveLength(1);
  });

  it("keeps the same short link when settings change, enforces download, and reports expiry", async () => {
    const { app, ready, adminToken, shares } = await fixture();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: true, expires_at: expiresAt });
    expect(created.status).toBe(201);
    const code = created.body.data.short_code;
    expect((await request(app).get(`/api/v1/public/documents/${code}/download`)).status).toBe(200);

    const updated = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false });
    expect(updated.body.data.short_code).toBe(code);
    expect((await request(app).get(`/api/v1/public/documents/${code}/download`)).status).toBe(403);
    const status = await request(app).get(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`);
    expect(status.body.data).toMatchObject({ short_code: code, can_manage: true });

    shares.records[0]!.expires_at = new Date(Date.now() - 1_000);
    const expired = await request(app).get(`/api/v1/public/documents/${code}`);
    expect(expired.status).toBe(410);
    expect(expired.body.error.code).toBe("EXPIRED");
  });

  it("does not leak a private linked document and exposes it only through its own active public share", async () => {
    const { app, ready, linked, relations, adminToken } = await fixture();
    relations.records.push({ id: new ObjectId().toHexString(), source_document_id: ready.id, target_document_id: linked.id, target_url: null, relation_type: "REFERENCES", note: "sensitive note", target_element_id: "section-2", created_by: adminId, created_at: new Date() });
    const sourceShare = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false });
    const sourceCode = sourceShare.body.data.short_code;
    const privateView = await request(app).get(`/api/v1/public/documents/${sourceCode}`);
    expect(privateView.body.data.relations[0]).toEqual({ relation_type: "REFERENCES", title: "Tài liệu liên kết yêu cầu đăng nhập", requires_login: true, target_element_id: null });
    expect(JSON.stringify(privateView.body)).not.toMatch(/Tài liệu đích riêng tư|PRIVATE-02|Tóm tắt không được rò rỉ|sensitive note/);

    const targetShare = await request(app).post(`/api/v1/documents/${linked.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ allow_download: false });
    const publicView = await request(app).get(`/api/v1/public/documents/${sourceCode}`);
    expect(publicView.body.data.relations[0]).toMatchObject({ title: "Tài liệu đích riêng tư", document_code: "PRIVATE-02", match_text: "sensitive note", short_code: targetShare.body.data.short_code, requires_login: false, target_element_id: "section-2" });
  });
});
