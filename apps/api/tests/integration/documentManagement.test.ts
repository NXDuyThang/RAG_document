import { sourceWordFixture } from "../helpers/sourceWordFixture";
import bcrypt from "bcrypt";
import request from "supertest";
import { ObjectId } from "mongodb";
import fs from "fs/promises";
import JSZip from "jszip";
import { createApp } from "../../src/app";
import type { DocumentBookmarkRepository, DocumentListFilter, DocumentRecord, DocumentRepository, RecentlyOpenedRepository } from "../../src/domain/documents/types";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";
import { encodeDocxMediaRef } from "../../src/domain/processing/DocumentMedia";
import { ConflictError, DependencyUnavailableError } from "../../src/common/errors/httpErrors";
import { sign } from "jsonwebtoken";
import { InMemoryProcessingQueue } from "../../src/infrastructure/queue/InMemoryProcessingQueue";
import { ProcessingService } from "../../src/domain/processing/ProcessingService";
import type { ProcessingRepository } from "../../src/domain/processing/types";

class Documents implements DocumentRepository {
  records: DocumentRecord[] = [];
  async ensureIndexes() {}
  async list(filter: DocumentListFilter, access: Record<string, unknown>) {
    let records = this.records.filter((item) => !item.deleted_at);
    if (access.status === "READY") records = records.filter((item) => item.status === "READY");
    if (Array.isArray(access.$or)) records = records.filter((item) => (access.$or as Array<Record<string, unknown>>).some((clause) => clause.access_level === item.access_level && (clause.department_id === undefined || String(clause.department_id) === item.department_id) && (clause.allowed_department_ids === undefined || item.allowed_department_ids.includes(String(clause.allowed_department_ids))) && (clause.allowed_user_ids === undefined || item.allowed_user_ids.includes(String(clause.allowed_user_ids)))));
    if (filter.query) { const query = filter.query.toLocaleLowerCase("vi"); records = records.filter((item) => item.title.toLocaleLowerCase("vi").includes(query)); }
    if (filter.department_id) records = records.filter((item) => item.department_id === filter.department_id);
    if (filter.category_id) records = records.filter((item) => item.category_id === filter.category_id);
    if (filter.status) records = records.filter((item) => item.status === filter.status);
    const fileTypes = filter.file_types ?? (filter.file_type ? [filter.file_type] : []);
    if (fileTypes.length > 0) records = records.filter((item) => fileTypes.includes(item.file_type));
    if (filter.access_level) records = records.filter((item) => item.access_level === filter.access_level);
    if (filter.created_from) records = records.filter((item) => item.created_at >= filter.created_from!);
    if (filter.created_to) records = records.filter((item) => item.created_at <= filter.created_to!);
    const sortBy = filter.sort_by ?? "created_at";
    const direction = filter.sort_order === "asc" ? 1 : -1;
    records.sort((left, right) => {
      const compared = sortBy === "title"
        ? left.title.localeCompare(right.title, "vi", { sensitivity: "base", numeric: true })
        : left.created_at.getTime() - right.created_at.getTime();
      return compared === 0 ? left.id.localeCompare(right.id) : compared * direction;
    });
    const total = records.length; const start = (filter.page - 1) * filter.limit;
    return { documents: records.slice(start, start + filter.limit), total };
  }
  async findById(id: string) { return this.records.find((item) => item.id === id) ?? null; }
  async findByCode(code: string) { return this.records.find((item) => item.document_code === code && !item.deleted_at) ?? null; }
  async create(record: Omit<DocumentRecord, "id">) { const created = { ...record, id: new ObjectId().toHexString() }; this.records.push(created); return created; }
  async update(id: string, values: Partial<DocumentRecord>) { const record = await this.findById(id); return record ? Object.assign(record, values) : null; }
  async softDelete(id: string, actor: string) { const record = await this.findById(id); if (!record || record.deleted_at) return null; return Object.assign(record, { deleted_at: new Date(), deleted_by: actor, cleanup_pending: true }); }
  async retryFailed(id: string) { const record = await this.findById(id); if (!record || record.status !== "FAILED" || record.deleted_at) return null; record.status = "PENDING"; delete record.processing_error; return record; }
  async cleanupResources() {}
  async completeCleanup(id: string) { const record = await this.findById(id); if (record) record.cleanup_pending = false; }
  async failCleanup(id: string, error: { code: string; message: string }) { const record = await this.findById(id); if (record) { record.cleanup_pending = true; record.cleanup_error = error; } }
}
class Storage { files = new Map<string, Buffer>(); failDelete = false; async save(input: { content?: Buffer; temporaryPath?: string }) { const key = new ObjectId().toHexString(); const content = input.content ?? await fs.readFile(input.temporaryPath!); this.files.set(key, content); return key; } async read(key: string) { const file = this.files.get(key); if (!file) throw new Error("missing"); return file; } async delete(key: string) { if (this.failDelete) throw new Error("cleanup"); this.files.delete(key); } }
class RecentDocuments implements RecentlyOpenedRepository {
  private readonly opened = new Map<string, Date>(); private clock = Date.now();
  constructor(private readonly documents: Documents) {}
  async ensureIndexes() {}
  async recordOpen(userId: string, documentId: string) { this.opened.set(`${userId}:${documentId}`, new Date(++this.clock)); }
  async listRecent(userId: string, limit: number, access: Record<string, unknown>) {
    let records = [...this.opened.entries()].filter(([key]) => key.startsWith(`${userId}:`)).map(([key, opened_at]) => ({ document: this.documents.records.find((item) => item.id === key.slice(userId.length + 1)), opened_at })).filter((row): row is { document: DocumentRecord; opened_at: Date } => Boolean(row.document) && !row.document!.deleted_at);
    if (access.status === "READY") records = records.filter((row) => row.document.status === "READY");
    if (Array.isArray(access.$or)) records = records.filter((row) => (access.$or as Array<Record<string, unknown>>).some((clause) => clause.access_level === row.document.access_level && (clause.department_id === undefined || String(clause.department_id) === row.document.department_id) && (clause.allowed_department_ids === undefined || row.document.allowed_department_ids.includes(String(clause.allowed_department_ids))) && (clause.allowed_user_ids === undefined || row.document.allowed_user_ids.includes(String(clause.allowed_user_ids)))));
    return records.sort((left, right) => right.opened_at.getTime() - left.opened_at.getTime()).slice(0, limit);
  }
}
class Bookmarks implements DocumentBookmarkRepository {
  private readonly values = new Map<string, Date>(); private clock = Date.now();
  constructor(private readonly documents: Documents) {}
  async ensureIndexes() {}
  async add(userId: string, documentId: string) { const key = `${userId}:${documentId}`; if (!this.values.has(key)) this.values.set(key, new Date(++this.clock)); }
  async remove(userId: string, documentId: string) { this.values.delete(`${userId}:${documentId}`); }
  async list(userId: string, limit: number, access: Record<string, unknown>) {
    let records = [...this.values.entries()].filter(([key]) => key.startsWith(`${userId}:`)).map(([key, bookmarked_at]) => ({ document: this.documents.records.find((item) => item.id === key.slice(userId.length + 1)), bookmarked_at })).filter((row): row is { document: DocumentRecord; bookmarked_at: Date } => Boolean(row.document) && !row.document!.deleted_at);
    if (access.status === "READY") records = records.filter((row) => row.document.status === "READY");
    if (Array.isArray(access.$or)) records = records.filter((row) => (access.$or as Array<Record<string, unknown>>).some((clause) => clause.access_level === row.document.access_level && (clause.department_id === undefined || String(clause.department_id) === row.document.department_id) && (clause.allowed_department_ids === undefined || row.document.allowed_department_ids.includes(String(clause.allowed_department_ids))) && (clause.allowed_user_ids === undefined || row.document.allowed_user_ids.includes(String(clause.allowed_user_ids)))));
    return records.sort((left, right) => right.bookmarked_at.getTime() - left.bookmarked_at.getTime()).slice(0, limit);
  }
}

const secret = "document-integration-secret-long-enough";
const departmentId = "64b000000000000000000001";
const otherDepartmentId = "64b000000000000000000099";
const categoryId = "64c000000000000000000001";
async function fixture(processingQueue?: import("../../src/infrastructure/queue/ProcessingQueue").ProcessingQueue) { const now = new Date(); const users: UserRecord[] = [{ id: "64a000000000000000000001", username: "admin", password_hash: await bcrypt.hash("AdminPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now }, { id: "64a000000000000000000002", username: "user", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User", role: "USER", department_id: departmentId, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now }]; const documents = new Documents(); const recentlyOpened = new RecentDocuments(documents); const storage = new Storage(); const masterData = new InMemoryMasterData([{ id: departmentId, name: "TCHC", code: "TCHC", status: "ACTIVE", created_at: now, updated_at: now }, { id: otherDepartmentId, name: "Other", code: "OTHER", status: "ACTIVE", created_at: now, updated_at: now }], [{ id: categoryId, name: "Quy trình", code: "QT", status: "ACTIVE", created_at: now, updated_at: now }]); const previewConverter = { convert: jest.fn(async () => Buffer.from("%PDF-1.7 office rendition")) }; const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentId, otherDepartmentId]), audits: new InMemoryAudits(), masterData, documents, recentlyOpened, storage, previewConverter, processingQueue, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 }); const login = async (username: "admin" | "user") => (await request(app).post("/api/v1/auth/login").send({ username, password: username === "admin" ? "AdminPass123!" : "UserPass123!" })).body.data.access_token as string; return { app, documents, storage, previewConverter, adminToken: await login("admin"), userToken: await login("user") }; }

describe("F03 document lifecycle API", () => {
  it("manages validity as admin only, preserves ACL and rejects invalid dates", async () => {
    const { app, documents, adminToken, userToken } = await fixture();
    const admin = { Authorization: "Bearer " + adminToken };
    const user = { Authorization: "Bearer " + userToken };
    const upload = (until: string) => request(app).post("/api/v1/documents").set(admin)
      .field("title", "Validity").field("document_code", "VALIDITY-TEST").field("category_id", categoryId).field("department_id", departmentId)
      .field("access_level", "PUBLIC").field("valid_until", until)
      .attach("file", Buffer.from("%PDF-1.7 validity"), { filename: "valid.pdf", contentType: "application/pdf" });
    await upload("2024-02-28").expect(400);
    const { body } = await upload("2099-12-31").expect(201);
    const from = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(body.data.created_at));
    expect(body.data.validity).toEqual({ from, until: "2099-12-31" });
    const path = "/api/v1/documents/" + body.data.id;
    const record = await documents.findById(body.data.id);
    record!.status = "READY";
    const read = await request(app).get(path).set(user).expect(200);
    expect(read.body.data.validity).toEqual(body.data.validity);
    const patch = { validity: { from, until: "2098-12-31" } };
    await request(app).patch(path).send(patch).expect(401);
    await request(app).patch(path).set(user).send(patch).expect(403);
    await request(app).patch("/api/v1/documents/" + new ObjectId().toHexString()).set(admin).send(patch).expect(404);
    for (const validity of [{ from: "2025-02-29", until: null }, { from: "2026-01-02", until: "2026-01-01" },
      { from: null, until: null }, { until: "2026-12-01" }, { from: null, until: "2026-01-01", unknown: true }]) {
      await request(app).patch(path).set(admin).send({ validity }).expect(400);
    }
    for (let i = 0; i < 2; i++) {
      const saved = await request(app).patch(path).set(admin).send(patch).expect(200);
      expect(saved.body.data).toMatchObject({ ...patch, access_level: "PUBLIC", status: "READY" });
    }
    const cleared = await request(app).patch(path).set(admin).send({ validity: null }).expect(200);
    expect(cleared.body.data.validity).toEqual({ from, until: null });
  });
  it("keeps server processing after JWT expiry and exposes progress safely after login", async () => {
    const queue = new InMemoryProcessingQueue();
    const { app, documents, storage, adminToken, userToken } = await fixture(queue);
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    const repository = {
      claim: async (id: string, lease: string) => {
        const document = await documents.findById(id);
        if (!document || document.status !== "PENDING") return null;
        Object.assign(document, { status: "PROCESSING", processing_lease_id: lease, processing_attempts: 1 });
        return { document, lease_id: lease, attempt: 1 };
      },
      renewLease: async (claim: { document: DocumentRecord }, _expires: Date, progress: DocumentRecord["processing_progress"]) => { claim.document.processing_progress = progress; return true; },
      saveExtraction: async () => undefined,
      replaceChunks: async () => undefined,
      complete: async (claim: { document: DocumentRecord }) => { claim.document.status = "READY"; claim.document.processing_progress = { stage: "COMPLETED", percent: 100, updated_at: new Date().toISOString() }; return true; },
      fail: async () => false,
    } as unknown as ProcessingRepository;
    const service = new ProcessingService(repository, storage as never, { extract: async (document) => {
      await blocked;
      return { raw_text: "Internal content", blocks: [], structured_document: { documentId: document.id, type: "structured_document", parserVersion: "test", pages: [{ pageNumber: 1, width: 100, height: 100, elements: [{ id: "p", type: "paragraph", order: 0, text: "Internal content" }] }] } };
    } }, { embedBatch: async (texts) => texts.map(() => [1, 2, 3]) }, { chunkSize: 10, overlap: 2, dimensions: 3, model: "test", leaseMs: 60000 });
    let finished!: () => void;
    const done = new Promise<void>((resolve) => { finished = resolve; });
    queue.registerHandler(async (job) => { try { await service.process(job.documentId); } finally { finished(); } });
    const upload = await request(app).post("/api/v1/documents").set("Authorization", `Bearer ${adminToken}`).field("title", "Large background job").field("document_code", "BACKGROUND-TEST").field("category_id", categoryId).field("department_id", departmentId).field("access_level", "PUBLIC").attach("file", Buffer.from("%PDF-1.7 background"), { filename: "background.pdf", contentType: "application/pdf" });
    const id = upload.body.data.id as string;
    expect(upload.status).toBe(201);
    const progress = await request(app).get(`/api/v1/documents/${id}`).set("Authorization", `Bearer ${adminToken}`);
    expect(progress.body.data.processing_progress).toMatchObject({ stage: "EXTRACTING", percent: 10 });
    const expired = sign({ sub: "64a000000000000000000001", role: "ADMIN", token_version: 0 }, secret, { expiresIn: -1 });
    expect((await request(app).get(`/api/v1/documents/${id}`).set("Authorization", `Bearer ${expired}`)).status).toBe(401);
    expect((await request(app).get(`/api/v1/documents/${id}`)).status).toBe(401);
    expect((await request(app).get(`/api/v1/documents/${id}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/documents/${id}/process/retry`).set("Authorization", `Bearer ${userToken}`)).status).toBe(403);
    expect((await request(app).post(`/api/v1/documents/${id}/process/retry`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
    expect((await request(app).get("/api/v1/documents/bad-id").set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/64b000000000000000000098").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    release();
    await done;
    const login = await request(app).post("/api/v1/auth/login").send({ username: "admin", password: "AdminPass123!" });
    const completed = await request(app).get(`/api/v1/documents/${id}`).set("Authorization", `Bearer ${login.body.data.access_token}`);
    expect(completed.body.data).toMatchObject({ status: "READY", processing_progress: { percent: 100 } });
    expect(completed.body.data).not.toHaveProperty("processing_lease_id");
    const userRead = await request(app).get(`/api/v1/documents/${id}`).set("Authorization", `Bearer ${userToken}`);
    expect(userRead.body.data).not.toHaveProperty("processing_progress");
  });
  let logSpy: jest.SpyInstance; beforeEach(() => { logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined); }); afterEach(() => logSpy.mockRestore());
  it("requires upload metadata before creating a document and respects the chosen active department", async () => {
    const { app, documents, adminToken, userToken } = await fixture();
    const required = { title: "Quy trình", document_code: "  DIRECT-TEST  ", category_id: categoryId, department_id: otherDepartmentId };
    const upload = (fields: Record<string, string>, token: string | null = adminToken) => {
      const submission = request(app).post("/api/v1/documents");
      if (token) submission.set("Authorization", `Bearer ${token}`);
      return submission.field(fields).field("access_level", "PUBLIC")
        .attach("file", Buffer.from("%PDF-1.7 demo"), { filename: "demo.pdf", contentType: "application/pdf" });
    };
    for (const name of Object.keys(required)) {
      const fields = Object.fromEntries(Object.entries(required).filter(([key]) => key !== name));
      const response = await upload(fields).expect(400);
      expect(response.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: name })]));
    }
    await upload({ ...required, document_code: "   " }).expect(400);
    await upload(required, null).expect(401);
    await upload(required, userToken).expect(403);
    const response = await upload(required).expect(201);
    expect(response.body.data).toMatchObject({ status: "PENDING", document_code: "DIRECT-TEST", department_id: otherDepartmentId });
    jest.spyOn(documents, "create").mockRejectedValueOnce(new ConflictError("Duplicate document code"));
    await upload(required).expect(409);
  });
  it("records recently opened documents idempotently and reapplies current access", async () => {
    const { app, documents, adminToken, userToken } = await fixture();
    const now = new Date(); const base = { original_file_name: "recent.pdf", storage_key: "key", file_type: "PDF" as const, mime_type: "application/pdf", file_size: 12, category_id: categoryId, allowed_department_ids: [] as string[], allowed_user_ids: [] as string[], status: "READY" as const, processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now };
    const first = await documents.create({ ...base, title: "Tài liệu đầu", checksum_sha256: "recent-1", department_id: departmentId, access_level: "PUBLIC" });
    const second = await documents.create({ ...base, title: "Tài liệu sau", checksum_sha256: "recent-2", department_id: departmentId, access_level: "PUBLIC" });
    const hidden = await documents.create({ ...base, title: "Ngoài quyền", checksum_sha256: "recent-hidden", department_id: otherDepartmentId, access_level: "DEPARTMENT" });
    const auth = { Authorization: `Bearer ${userToken}` };
    expect((await request(app).post(`/api/v1/documents/${first.id}/open`).set(auth)).status).toBe(204);
    expect((await request(app).post(`/api/v1/documents/${second.id}/open`).set(auth)).status).toBe(204);
    expect((await request(app).post(`/api/v1/documents/${first.id}/open`).set(auth)).status).toBe(204);
    const recent = await request(app).get("/api/v1/documents/recent?limit=2").set(auth);
    expect(recent.status).toBe(200); expect(recent.body.data.map((item: { id: string }) => item.id)).toEqual([first.id, second.id]); expect(recent.body.data[0]).toEqual(expect.objectContaining({ recently_opened_at: expect.any(String) }));
    const adminRecent = await request(app).get("/api/v1/users/64a000000000000000000002/recent-documents?limit=2").set("Authorization", `Bearer ${adminToken}`);
    expect(adminRecent.status).toBe(200); expect(adminRecent.body.data.map((item: { id: string }) => item.id)).toEqual([first.id, second.id]);
    expect((await request(app).get("/api/v1/users/64a000000000000000000002/recent-documents").set(auth)).status).toBe(403);
    expect((await request(app).get("/api/v1/users/not-an-id/recent-documents").set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).post(`/api/v1/documents/${hidden.id}/open`).set(auth)).status).toBe(404);
    expect((await request(app).post("/api/v1/documents/64b000000000000000000099/open").set(auth)).status).toBe(404);
    expect((await request(app).post("/api/v1/documents/not-an-id/open").set(auth)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/recent?limit=0").set(auth)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/recent")).status).toBe(401);
    first.access_level = "RESTRICTED"; first.allowed_user_ids = [];
    expect((await request(app).get("/api/v1/documents/recent").set(auth)).body.data.map((item: { id: string }) => item.id)).toEqual([second.id]);
  });
  it("adds, lists and removes bookmarks idempotently without expanding access", async () => {
    const now = new Date();
    const users: UserRecord[] = [{ id: "64a000000000000000000002", username: "user", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User", role: "USER", department_id: departmentId, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now }];
    const documents = new Documents(); const bookmarks = new Bookmarks(documents); const storage = new Storage();
    const masterData = new InMemoryMasterData([{ id: departmentId, name: "TCHC", code: "TCHC", status: "ACTIVE", created_at: now, updated_at: now }, { id: otherDepartmentId, name: "Other", code: "OTHER", status: "ACTIVE", created_at: now, updated_at: now }], [{ id: categoryId, name: "Quy trình", code: "QT", status: "ACTIVE", created_at: now, updated_at: now }]);
    const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentId, otherDepartmentId]), audits: new InMemoryAudits(), masterData, documents, bookmarks, storage, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
    const login = await request(app).post("/api/v1/auth/login").send({ username: "user", password: "UserPass123!" }); const auth = { Authorization: `Bearer ${login.body.data.access_token}` };
    const base = { original_file_name: "bookmark.pdf", storage_key: "key", file_type: "PDF" as const, mime_type: "application/pdf", file_size: 12, category_id: categoryId, allowed_department_ids: [] as string[], allowed_user_ids: [] as string[], status: "READY" as const, processing_attempts: 1, chunk_count: 1, created_by: users[0]!.id, created_at: now, updated_at: now };
    const visible = await documents.create({ ...base, title: "Được đánh dấu", checksum_sha256: "bookmark-visible", department_id: departmentId, access_level: "PUBLIC" });
    const hidden = await documents.create({ ...base, title: "Ngoài quyền", checksum_sha256: "bookmark-hidden", department_id: otherDepartmentId, access_level: "DEPARTMENT" });
    expect((await request(app).put(`/api/v1/documents/${visible.id}/bookmark`).set(auth)).status).toBe(204);
    expect((await request(app).put(`/api/v1/documents/${visible.id}/bookmark`).set(auth)).status).toBe(204);
    const listed = await request(app).get("/api/v1/documents/bookmarks?limit=20").set(auth);
    expect(listed.status).toBe(200); expect(listed.body.data).toHaveLength(1); expect(listed.body.data[0]).toEqual(expect.objectContaining({ id: visible.id, bookmarked_at: expect.any(String) }));
    expect((await request(app).put(`/api/v1/documents/${hidden.id}/bookmark`).set(auth)).status).toBe(404);
    expect((await request(app).put("/api/v1/documents/not-an-id/bookmark").set(auth)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/bookmarks?limit=0").set(auth)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/bookmarks")).status).toBe(401);
    visible.access_level = "RESTRICTED"; visible.allowed_user_ids = [];
    expect((await request(app).get("/api/v1/documents/bookmarks").set(auth)).body.data).toEqual([]);
    expect((await request(app).delete(`/api/v1/documents/${visible.id}/bookmark`).set(auth)).status).toBe(204);
    expect((await request(app).delete(`/api/v1/documents/${visible.id}/bookmark`).set(auth)).status).toBe(204);
  });
  it("returns AI summary only through an authorized document DTO", async () => {
    const { app, documents, userToken } = await fixture(); const now = new Date("2026-09-10T10:00:00.000Z");
    const record = await documents.create({ title: "Tài liệu có tóm tắt", original_file_name: "summary.pdf", storage_key: "key", file_type: "PDF", mime_type: "application/pdf", file_size: 12, checksum_sha256: "summary-ready", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, ai_summary: "Đây là bản tóm tắt được phép xem.", ai_summary_status: "READY", ai_summary_model: "chat-model", ai_summary_content_revision: 0, ai_summary_updated_at: now, created_by: "64a000000000000000000001", created_at: now, updated_at: now });
    const authorized = await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${userToken}`);
    expect(authorized.status).toBe(200); expect(authorized.body.data).toEqual(expect.objectContaining({ ai_summary: "Đây là bản tóm tắt được phép xem.", ai_summary_status: "READY", ai_summary_model: "chat-model", ai_summary_content_revision: 0, ai_summary_updated_at: now.toISOString() }));
    // An indexed document remains readable while background summary is pending or failed.
    for (const summaryStatus of ["PENDING", "FAILED"] as const) {
      record.ai_summary_status = summaryStatus;
      record.ai_summary_lease_id = "private-worker-lease";
      const pending = await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${userToken}`);
      expect(pending.status).toBe(200);
      expect(pending.body.data).toMatchObject({ status: "READY", chunk_count: 1, ai_summary_status: summaryStatus, ai_summary: null });
      expect(JSON.stringify(pending.body)).not.toContain("private-worker-lease");
      expect((await request(app).post(`/api/v1/documents/${record.id}/open`).set("Authorization", `Bearer ${userToken}`)).status).toBe(204);
    }
    record.access_level = "RESTRICTED";
    const denied = await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${userToken}`);
    expect(denied.status).toBe(404); expect(JSON.stringify(denied.body)).not.toContain("bản tóm tắt");
    expect((await request(app).get(`/api/v1/documents/${record.id}`)).status).toBe(401);
  });
  it("preserves a Vietnamese UTF-8 filename received through multipart", async () => { const { app, adminToken } = await fixture(); const response = await request(app).post("/api/v1/documents").set("Authorization", `Bearer ${adminToken}`).field("title", "Người lái đò Sông Đà").field("document_code", "UTF8-TEST").field("category_id", categoryId).field("department_id", departmentId).field("access_level", "PUBLIC").attach("file", Buffer.from("%PDF-1.7 demo"), { filename: "NGƯỜI LÁI ĐÒ SÔNG ĐÀ.pdf", contentType: "application/pdf" }); expect(response.status).toBe(201); expect(response.body.data.original_file_name).toBe("NGƯỜI LÁI ĐÒ SÔNG ĐÀ.pdf"); });
  it("searches and filters document metadata without expanding document access", async () => {
    const { app, documents, userToken } = await fixture();
    const base = { original_file_name: "policy.pdf", storage_key: "key", file_type: "PDF" as const, mime_type: "application/pdf", file_size: 12, checksum_sha256: "filter", category_id: categoryId, allowed_department_ids: [] as string[], allowed_user_ids: [] as string[], status: "READY" as const, processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", updated_at: new Date("2026-08-15T12:00:00.000Z") };
    const visible = await documents.create({ ...base, title: "Quy trình tuyển dụng", description: "Chính sách nhân sự", document_code: "HR-2026", department_id: departmentId, access_level: "DEPARTMENT", checksum_sha256: "visible", created_at: new Date("2026-08-15T12:00:00.000Z") });
    await documents.create({ ...base, title: "Quy trình tuyển dụng bí mật", document_code: "HR-SECRET", department_id: otherDepartmentId, access_level: "DEPARTMENT", checksum_sha256: "hidden", created_at: new Date("2026-08-16T12:00:00.000Z") });
    await documents.create({ ...base, title: "Quy trình tuyển dụng cũ", document_code: "HR-OLD", department_id: departmentId, access_level: "PUBLIC", checksum_sha256: "old", created_at: new Date("2025-01-01T12:00:00.000Z") });

    const url = `/api/v1/documents?query=${encodeURIComponent("tuyển dụng")}&department_id=${departmentId}&category_id=${categoryId}&file_type=PDF&access_level=DEPARTMENT&created_from=2026-08-01T00:00:00.000Z&created_to=2026-08-31T23:59:59.999Z&page=1&limit=1`;
    const first = await request(app).get(url).set("Authorization", `Bearer ${userToken}`);
    const repeated = await request(app).get(url).set("Authorization", `Bearer ${userToken}`);
    expect(first.status).toBe(200); expect(first.body.data.map((item: { id: string }) => item.id)).toEqual([visible.id]);
    expect(first.body.meta).toEqual({ page: 1, limit: 1, total: 1, total_pages: 1 });
    expect(repeated.body).toEqual(first.body);
    expect((await request(app).get("/api/v1/documents?query=nhân%20sự").set("Authorization", `Bearer ${userToken}`)).body.data).toEqual([]);
    expect((await request(app).get("/api/v1/documents?query=SECRET").set("Authorization", `Bearer ${userToken}`)).body.data).toEqual([]);
    expect((await request(app).get("/api/v1/documents?created_from=2026-09-01T00:00:00.000Z&created_to=2026-08-01T00:00:00.000Z").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents?department_id=invalid").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents")).status).toBe(401);
  });
  it("sorts the authorized result set by Vietnamese title before pagination", async () => {
    const { app, documents, userToken } = await fixture();
    const now = new Date("2026-09-01T00:00:00.000Z");
    const base = { original_file_name: "sort.pdf", storage_key: "key", file_type: "PDF" as const, mime_type: "application/pdf", file_size: 12, category_id: categoryId, department_id: departmentId, access_level: "PUBLIC" as const, allowed_department_ids: [] as string[], allowed_user_ids: [] as string[], status: "READY" as const, processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now };
    await documents.create({ ...base, title: "Báo cáo 10", checksum_sha256: "sort-b10" });
    const first = await documents.create({ ...base, title: "Báo cáo 2", checksum_sha256: "sort-b2" });
    const second = await documents.create({ ...base, title: "Áp dụng", checksum_sha256: "sort-a" });
    await documents.create({ ...base, title: "Bí mật", checksum_sha256: "sort-hidden", department_id: otherDepartmentId, access_level: "DEPARTMENT" });

    const ascending = await request(app).get("/api/v1/documents?sort_by=title&sort_order=asc&page=1&limit=2").set("Authorization", `Bearer ${userToken}`);
    const descending = await request(app).get("/api/v1/documents?sort_by=title&sort_order=desc").set("Authorization", `Bearer ${userToken}`);
    expect(ascending.status).toBe(200);
    expect(ascending.body.data.map((item: { id: string }) => item.id)).toEqual([second.id, first.id]);
    expect(ascending.body.meta).toEqual({ page: 1, limit: 2, total: 3, total_pages: 2 });
    expect(descending.body.data.map((item: { title: string }) => item.title)).toEqual(["Báo cáo 10", "Báo cáo 2", "Áp dụng"]);
    expect((await request(app).get("/api/v1/documents?sort_by=updated_at").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents?sort_by=title&sort_order=sideways").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
  });
  it("ANDs filter dimensions while ORing equivalent file types inside one group", async () => {
    const { app, documents, userToken } = await fixture();
    const now = new Date("2026-09-02T00:00:00.000Z");
    const base = { original_file_name: "sheet.xls", storage_key: "key", mime_type: "application/vnd.ms-excel", file_size: 12, category_id: categoryId, department_id: departmentId, access_level: "PUBLIC" as const, allowed_department_ids: [] as string[], allowed_user_ids: [] as string[], status: "READY" as const, processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now };
    const xls = await documents.create({ ...base, title: "Bảng tính cũ", file_type: "XLS", checksum_sha256: "filter-xls" });
    const xlsx = await documents.create({ ...base, title: "Bảng tính mới", file_type: "XLSX", original_file_name: "sheet.xlsx", mime_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", checksum_sha256: "filter-xlsx" });
    await documents.create({ ...base, title: "Văn bản Word", file_type: "DOCX", original_file_name: "doc.docx", mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", checksum_sha256: "filter-docx" });
    await documents.create({ ...base, title: "Bảng tính không có quyền", file_type: "XLSX", checksum_sha256: "filter-hidden", access_level: "RESTRICTED" });
    await documents.create({ ...base, title: "Bảng tính khác phòng", file_type: "XLSX", checksum_sha256: "filter-other-department", department_id: otherDepartmentId });

    const url = `/api/v1/documents?department_id=${departmentId}&category_id=${categoryId}&status=READY&file_types=XLS&file_types=XLSX&sort_by=title&sort_order=asc`;
    const grouped = await request(app).get(url).set("Authorization", `Bearer ${userToken}`);
    expect(grouped.status).toBe(200);
    expect(grouped.body.data.map((item: { id: string }) => item.id).sort()).toEqual([xls.id, xlsx.id].sort());
    expect(grouped.body.meta.total).toBe(2);

    const legacy = await request(app).get("/api/v1/documents?file_type=XLS").set("Authorization", `Bearer ${userToken}`);
    expect(legacy.status).toBe(200);
    expect(legacy.body.data.map((item: { id: string }) => item.id)).toEqual([xls.id]);
    expect((await request(app).get("/api/v1/documents?file_types=XLS&file_types=EXE").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents?file_type=XLS&file_types=XLSX").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents?file_types=XLS")).status).toBe(401);
  });
  it("hides non-ready documents, then permits download after READY", async () => { const { app, documents, storage, userToken } = await fixture(); const now = new Date(); const record = await documents.create({ title: "Public", original_file_name: "public.pdf", storage_key: await storage.save({ content: Buffer.from("%PDF-1.7") }), file_type: "PDF", mime_type: "application/pdf", file_size: 8, checksum_sha256: "x", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "PENDING", processing_attempts: 0, chunk_count: 0, created_by: "64a000000000000000000001", created_at: now, updated_at: now }); expect((await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404); record.status = "READY"; const download = await request(app).get(`/api/v1/documents/${record.id}/download`).set("Authorization", `Bearer ${userToken}`); expect(download.status).toBe(200); expect(download.headers["content-disposition"]).toContain("public.pdf"); });
  it("applies an access change on the next request with the same token", async () => { const { app, documents, storage, adminToken, userToken } = await fixture(); const now = new Date(); const record = await documents.create({ title: "Restricted", original_file_name: "restricted.pdf", storage_key: await storage.save({ content: Buffer.from("%PDF-1.7") }), file_type: "PDF", mime_type: "application/pdf", file_size: 8, checksum_sha256: "z", category_id: categoryId, department_id: otherDepartmentId, access_level: "DEPARTMENT", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now }); expect((await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404); expect((await request(app).patch(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${adminToken}`).send({ access_level: "PUBLIC" })).status).toBe(200); expect((await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(200); });
  it("allows only one concurrent retry and keeps failed cleanup pending", async () => { const { app, documents, storage, adminToken } = await fixture(); const now = new Date(); const record = await documents.create({ title: "Failed", original_file_name: "failed.pdf", storage_key: await storage.save({ content: Buffer.from("%PDF-1.7") }), file_type: "PDF", mime_type: "application/pdf", file_size: 8, checksum_sha256: "y", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "FAILED", processing_attempts: 1, chunk_count: 0, created_by: "64a000000000000000000001", created_at: now, updated_at: now }); const [first, second] = await Promise.all([request(app).post(`/api/v1/documents/${record.id}/process/retry`).set("Authorization", `Bearer ${adminToken}`), request(app).post(`/api/v1/documents/${record.id}/process/retry`).set("Authorization", `Bearer ${adminToken}`)]); expect([first.status, second.status].sort()).toEqual([202, 409]); record.status = "FAILED"; storage.failDelete = true; expect((await request(app).delete(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(204); expect(record.cleanup_pending).toBe(true); expect(record.cleanup_error?.code).toBe("CLEANUP_FAILED"); expect((await request(app).get(`/api/v1/documents/${record.id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404); });
  it("serves embedded media only after authentication and document authorization", async () => {
    const { app, documents, storage, userToken } = await fixture();
    const image = Buffer.from("89504e470d0a1a0a", "hex");
    const archive = new JSZip(); archive.file("word/media/image1.png", image);
    const now = new Date();
    const publicDocument = await documents.create({ title: "Media", original_file_name: "media.docx", storage_key: await storage.save({ content: await archive.generateAsync({ type: "nodebuffer" }) }), file_type: "DOCX", mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", file_size: 8, checksum_sha256: "m", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now });
    const mediaRef = encodeDocxMediaRef("word/media/image1.png");
    expect((await request(app).get(`/api/v1/documents/${publicDocument.id}/media/${mediaRef}`)).status).toBe(401);
    expect((await request(app).get(`/api/v1/documents/${publicDocument.id}/media/invalid`).set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    const visible = await request(app).get(`/api/v1/documents/${publicDocument.id}/media/${mediaRef}`).set("Authorization", `Bearer ${userToken}`);
    expect(visible.status).toBe(200); expect(visible.headers["content-type"]).toContain("image/png"); expect(visible.body).toEqual(image);
    const missingRef = encodeDocxMediaRef("word/media/missing.png");
    expect((await request(app).get(`/api/v1/documents/${publicDocument.id}/media/${missingRef}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/documents/64d000000000000000000099/media/${mediaRef}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    const { id: _publicId, ...publicValues } = publicDocument;
    const forbidden = await documents.create({ ...publicValues, title: "Private", storage_key: publicDocument.storage_key, access_level: "DEPARTMENT", department_id: otherDepartmentId, created_at: now, updated_at: now });
    expect((await request(app).get(`/api/v1/documents/${forbidden.id}/media/${mediaRef}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
  });

  it.each([
    ["DOC", "application/msword"],
    ["DOCX", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["XLS", "application/vnd.ms-excel"],
    ["XLSX", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ] as const)("serves %s renditions with authentication, READY-state and document ACL checks", async (fileType, mimeType) => {
    const { app, documents, storage, previewConverter, adminToken, userToken } = await fixture();
    const now = new Date();
    const content = Buffer.from("demo office content");
    const record = await documents.create({ title: "Office", original_file_name: `office.${fileType.toLowerCase()}`, storage_key: await storage.save({ content }), file_type: fileType, mime_type: mimeType, file_size: content.length, checksum_sha256: "office-checksum", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now });

    expect((await request(app).get(`/api/v1/documents/${record.id}/preview`)).status).toBe(401);
    expect((await request(app).get("/api/v1/documents/not-an-object-id/preview").set("Authorization", `Bearer ${userToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/64d000000000000000000099/preview").set("Authorization", `Bearer ${userToken}`)).status).toBe(404);

    const first = await request(app).get(`/api/v1/documents/${record.id}/preview`).set("Authorization", `Bearer ${userToken}`);
    const second = await request(app).get(`/api/v1/documents/${record.id}/preview`).set("Authorization", `Bearer ${userToken}`);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.headers["content-type"]).toContain("application/pdf");
    expect(first.headers["content-disposition"]).toContain("office.pdf");
    expect(first.body).toEqual(Buffer.from("%PDF-1.7 office rendition"));
    expect(previewConverter.convert).toHaveBeenCalledWith(content, fileType);

    record.access_level = "DEPARTMENT";
    record.department_id = otherDepartmentId;
    expect((await request(app).get(`/api/v1/documents/${record.id}/preview`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    record.status = "PENDING";
    expect((await request(app).get(`/api/v1/documents/${record.id}/preview`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(409);
  });

  it("serves source Word reading through real JWT auth and rechecks ACL on cache hits", async () => {
    const { app, documents, storage, adminToken, userToken } = await fixture();
    const content = await sourceWordFixture(), now = new Date();
    const record = await documents.create({ title: "Word", original_file_name: "source.docx", storage_key: await storage.save({ content }), file_type: "DOCX", mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", file_size: content.length, checksum_sha256: "reading-checksum", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now });
    const url = `/api/v1/documents/${record.id}/reading`;
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url).set("Authorization", "Bearer invalid")).status).toBe(401);
    const result = await request(app).get(url).set("Authorization", `Bearer ${userToken}`);
    expect(result.status).toBe(200); expect(result.body.data.html).toContain("Nội dung tài liệu");
    record.access_level = "DEPARTMENT"; record.department_id = otherDepartmentId;
    expect((await request(app).get(url).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    expect((await request(app).get(url).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    record.deleted_at = now;
    expect((await request(app).get(url).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });

  it("serves a PDF original without invoking the Office converter", async () => {
    const { app, documents, storage, previewConverter, userToken } = await fixture();
    const now = new Date();
    const content = Buffer.from("%PDF-1.7 original");
    const record = await documents.create({ title: "PDF", original_file_name: "source.pdf", storage_key: await storage.save({ content }), file_type: "PDF", mime_type: "application/pdf", file_size: content.length, checksum_sha256: "pdf-checksum", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now });
    const response = await request(app).get(`/api/v1/documents/${record.id}/preview`).set("Authorization", `Bearer ${userToken}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual(content);
    expect(previewConverter.convert).not.toHaveBeenCalled();
  });

  it("returns a safe dependency error when Office conversion fails", async () => {
    const { app, documents, storage, previewConverter, userToken } = await fixture();
    previewConverter.convert.mockRejectedValueOnce(new DependencyUnavailableError("Không thể tạo bản xem trước PDF từ tài liệu Office"));
    const now = new Date();
    const record = await documents.create({ title: "Broken preview", original_file_name: "broken.doc", storage_key: await storage.save({ content: Buffer.from("office") }), file_type: "DOC", mime_type: "application/msword", file_size: 6, checksum_sha256: "broken-preview", category_id: categoryId, department_id: departmentId, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", processing_attempts: 1, chunk_count: 1, created_by: "64a000000000000000000001", created_at: now, updated_at: now });
    const response = await request(app).get(`/api/v1/documents/${record.id}/preview`).set("Authorization", `Bearer ${userToken}`);
    expect(response.status).toBe(503);
    expect(response.body.error).toEqual(expect.objectContaining({ code: "DEPENDENCY_UNAVAILABLE" }));
  });
});
