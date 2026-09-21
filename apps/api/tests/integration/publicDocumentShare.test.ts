import bcrypt from "bcrypt";
import request from "supertest";
import { ObjectId } from "mongodb";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import type { DocumentListFilter, DocumentRecord, DocumentRepository } from "../../src/domain/documents/types";
import type { ProcessingRepository } from "../../src/domain/processing/types";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository } from "../../src/domain/publicShares/types";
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
  async createActive(documentId: string, tokenHash: string, actorId: string, createdAt: Date) {
    if (await this.findActiveByDocumentId(documentId)) return null;
    const share = { id: new ObjectId().toHexString(), document_id: documentId, token_hash: tokenHash, active: true, created_by: actorId, created_at: createdAt };
    this.records.push(share); return share;
  }
  async revokeActive(documentId: string, actorId: string, revokedAt: Date) { const share = await this.findActiveByDocumentId(documentId); if (!share) return false; share.active = false; share.revoked_by = actorId; share.revoked_at = revokedAt; return true; }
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
  const documents = new Documents([base, pending]);
  const shares = new PublicShares();
  const audits = new InMemoryAudits();
  const processing = { getRawText: async (documentId: string) => documentId === base.id ? "Nội dung đã được phép công khai." : null } as ProcessingRepository;
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentId]), audits, masterData: new InMemoryMasterData([], []), documents, processingRepository: processing, publicDocumentShares: shares, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "admin" | "user") => (await request(app).post("/api/v1/auth/login").send({ username, password: username === "admin" ? "AdminPass123!" : "UserPass123!" })).body.data.access_token as string;
  return { app, documents, shares, audits, ready: base, pending, adminToken: await login("admin"), userToken: await login("user") };
}

describe("public document share", () => {
  let logSpy: jest.SpyInstance;
  beforeEach(() => { logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined); });
  afterEach(() => logSpy.mockRestore());

  it("lets only Admin publish a READY document and returns a minimal public read-only view", async () => {
    const { app, ready, adminToken, userToken, audits } = await fixture();
    expect((await request(app).post(`/api/v1/documents/${ready.id}/public-share`)).status).toBe(401);
    expect((await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`)).status).toBe(403);

    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`);
    expect(created.status).toBe(201);
    expect(created.body.data.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const publicView = await request(app).get(`/api/v1/public/documents/${created.body.data.token}`);
    expect(publicView.status).toBe(200);
    expect(publicView.headers["cache-control"]).toBe("no-store");
    expect(publicView.headers["x-robots-tag"]).toContain("noindex");
    expect(publicView.headers["referrer-policy"]).toBe("no-referrer");
    expect(publicView.body.data).toEqual({ document_code: "QT-01", title: "Quy trình công khai", description: "Bản chỉ đọc", file_type: "PDF", version: "1.0", updated_at: ready.updated_at.toISOString(), content: "Nội dung đã được phép công khai." });
    expect(JSON.stringify(publicView.body)).not.toMatch(/secret-storage-key|secret-checksum|RESTRICTED|64d000000000000000000001/);
    expect((await request(app).get(`/api/v1/public/documents/${created.body.data.token}/download`)).status).toBe(404);
    expect(audits.entries.some((entry) => entry.action === "DOCUMENT_PUBLIC_SHARE_CREATED" && entry.actor_user_id === adminId)).toBe(true);
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(created.body.data.token);
  });

  it("validates tokens and hides missing resources", async () => {
    const { app, adminToken } = await fixture();
    expect((await request(app).get("/api/v1/public/documents/not-a-token")).status).toBe(400);
    expect((await request(app).get(`/api/v1/public/documents/${"a".repeat(43)}`)).status).toBe(404);
    expect((await request(app).get("/api/v1/documents/64d000000000000000000099/public-share").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });

  it("rejects non-READY and concurrent duplicate publication", async () => {
    const { app, ready, pending, adminToken } = await fixture();
    expect((await request(app).post(`/api/v1/documents/${pending.id}/public-share`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    const results = await Promise.all([
      request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`),
      request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it("revokes immediately and treats repeated revocation as idempotent", async () => {
    const { app, ready, adminToken, audits } = await fixture();
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`);
    const url = `/api/v1/public/documents/${created.body.data.token}`;
    expect((await request(app).get(url)).status).toBe(200);
    ready.status = "PENDING";
    expect((await request(app).get(url)).status).toBe(404);
    ready.status = "READY";
    expect((await request(app).get(url)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect((await request(app).get(url)).status).toBe(404);
    expect((await request(app).delete(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204);
    expect(audits.entries.filter((entry) => entry.action === "DOCUMENT_PUBLIC_SHARE_REVOKED")).toHaveLength(1);
  });
});
