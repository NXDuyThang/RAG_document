import bcrypt from "bcrypt";
import crypto from "crypto";
import fs from "fs/promises";
import request from "supertest";
import { ObjectId } from "mongodb";
import { createApp } from "../../src/app";
import { ConflictError } from "../../src/common/errors/httpErrors";
import type { DocumentRecord, DocumentListFilter } from "../../src/domain/documents/types";
import { DocumentAccessService } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";
import { VersionDocuments } from "../helpers/documentVersionFixture";
import { InMemoryUsers, InMemoryDepartments, InMemoryAudits } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const department = "64b000000000000000000001", category = "64d000000000000000000001";
const content = Buffer.from("%PDF-1.7 synthetic submission");
class Submissions extends VersionDocuments {
  async create(record: Omit<DocumentRecord, "id">) {
    if (this.records.some(r => r.checksum_sha256 === record.checksum_sha256 || (record.document_code && r.document_code === record.document_code))) throw new ConflictError("Duplicate file or code");
    const created = { ...record, id: new ObjectId().toHexString() }; this.records.push(created); return created;
  }
  async list(filter?: DocumentListFilter, access?: Record<string, unknown>) {
    const matches = this.records.filter(r => !r.deleted_at && !["PENDING_REVIEW", "REJECTED", "WITHDRAWN"].includes(r.status) && (!access?.status || r.status === access.status) && (!filter?.status || r.status === filter.status));
    return { documents: matches, total: matches.length };
  }
  async listSubmissions(owner: string | undefined, page: number, limit: number, _readable?: Record<string, unknown>, status?: DocumentRecord["status"]) {
    const matches = this.records.filter(r => r.submitted_at && !r.deleted_at && (!status || r.status === status) && (!owner || (r.created_by === owner && (r.review_decision !== "APPROVED" || ((!_readable?.status || r.status === _readable.status) && (r.access_level !== "RESTRICTED" || r.allowed_user_ids.includes(owner)))))));
    return { documents: matches.slice((page - 1) * limit, page * limit), total: matches.length };
  }
  async updateSubmission(previous: DocumentRecord, values: Partial<DocumentRecord>) {
    const r = this.records.find(r => r.id === previous.id && !r.deleted_at && r.submitted_at && r.created_by === previous.created_by && ["PENDING_REVIEW", "REJECTED"].includes(previous.status) && r.status === previous.status && r.updated_at.getTime() === previous.updated_at.getTime());
    if (!r) return null;
    Object.assign(r, values); return r;
  }
}
async function fixture() {
  const now = new Date(), password_hash = await bcrypt.hash("TestPass123!", 4);
  const admin: UserRecord = { id: "64a000000000000000000001", username: "admin", display_name: "Admin", password_hash, role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
  const user: UserRecord = { ...admin, id: "64a000000000000000000002", username: "user", role: "USER", department_id: department };
  const other: UserRecord = { ...user, id: "64a000000000000000000003", username: "other" };
  const users = new InMemoryUsers([admin, user, other]), documents = new Submissions(), audits = new InMemoryAudits();
  const masterData = new InMemoryMasterData([{ id: department, name: "Demo", code: "DEMO", status: "ACTIVE", created_at: now, updated_at: now }], [{ id: category, name: "Demo", code: "DEMO", status: "ACTIVE", created_at: now, updated_at: now }]);
  const files = new Map<string, Buffer>();
  const storage = { save: jest.fn(async (input: { content?: Buffer; temporaryPath?: string }) => { const key = crypto.randomUUID(); files.set(key, input.content ?? await fs.readFile(input.temporaryPath!)); return key; }), read: jest.fn(async (key: string) => files.get(key)!), delete: jest.fn(async (key: string) => { files.delete(key); }) };
  const queue = { enqueue: jest.fn(async (_job: { documentId: string }) => {}), registerHandler: jest.fn(), depth: () => 0 };
  const app = createApp({ users, departments: new InMemoryDepartments([department]), audits, masterData, documents, storage, processingQueue: queue, jwtSecret: "submission-tests-secret-long-enough", bcryptRounds: 4 });
  const login = async (username: string) => (await request(app).post("/api/v1/auth/login").send({ username, password: "TestPass123!" })).body.data.access_token;
  const userToken = await login("user"), adminToken = await login("admin"), otherToken = await login("other");
  const upload = (token: string | null = userToken, file = content, mime = "application/pdf", name = "demo.pdf") => {
    const req = request(app).post("/api/v1/document-submissions");
    if (token) req.set("authorization", `Bearer ${token}`);
    return req.field("title", "Synthetic document").field("document_code", "SUB01").field("category_id", category).field("department_id", department).field("access_level", "PUBLIC").attach("file", file, { filename: name, contentType: mime });
  };
  const action = (id: string, suffix: string, token: string, body: object) => request(app).post(`/api/v1/document-submissions/${id}/${suffix}`).set("authorization", `Bearer ${token}`).send(body);
  return { app, users, user, other, admin, documents, storage, files, queue, audits, userToken, adminToken, otherToken, upload, action };
}

async function rejectedFixture() {
  const f = await fixture(), uploaded = await f.upload();
  const rejected = await f.action(uploaded.body.data.id, "review", f.adminToken, { expected_updated_at: uploaded.body.data.updated_at, decision: "REJECTED", reason: "Bổ sung thông tin" });
  expect(rejected.status).toBe(200);
  const d = rejected.body.data;
  const resend = (token: string | null = f.userToken, expected = d.updated_at, code = "SUB01") => {
    const req = request(f.app).post(`/api/v1/document-submissions/${d.id}/resubmit`);
    if (token) req.set("authorization", `Bearer ${token}`);
    return req.field("expected_updated_at", expected).field("title", "Đã bổ sung").field("document_code", code).field("category_id", category).field("department_id", department).field("access_level", "PUBLIC");
  };
  return { ...f, d, resend };
}

test("owner edits and resubmits rejected document, preserving review history and identity without processing", async () => {
  const f = await rejectedFixture(); const original = f.documents.records[0]!.storage_key;
  expect((await f.resend(f.userToken, f.d.updated_at, "   ")).status).toBe(400);
  const r = await f.resend(); expect(r.status).toBe(200); expect(r.body.data.id).toBe(f.d.id); expect(r.body.data.document_code).toBe(f.d.document_code);
  expect(r.body.data.status).toBe("PENDING_REVIEW"); expect(r.body.data.version).toBe("v1");
  expect(r.body.data.review_reason).toBeNull(); expect(r.body.data.submission_history.map((e: {action:string})=>e.action)).toEqual(["REJECTED", "RESUBMITTED"]);
  expect(r.body.data.submission_history[0].reason).toBe("Bổ sung thông tin");
  expect(f.documents.records[0]!.storage_key).toBe(original); expect(f.queue.enqueue).not.toHaveBeenCalled();
  expect(f.audits.entries.some(e=>e.action === "DOCUMENT_SUBMISSION_RESUBMITTED")).toBe(true);
  expect((await f.resend()).status).toBe(409);
  const approved = await f.action(f.d.id, "review", f.adminToken, { expected_updated_at: r.body.data.updated_at, decision: "APPROVED" });
  expect(approved.status).toBe(200); expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
});

test("resubmit can replace a validated original, archives previous file and retains v1", async () => {
  const f=await rejectedFixture(), old=f.documents.records[0]!.storage_key;
  const r=await f.resend().attach("file",Buffer.from("%PDF-1.7 corrected synthetic"),{filename:"corrected.pdf",contentType:"application/pdf"});
  expect(r.status).toBe(200); expect(r.body.data.original_file_name).toBe("corrected.pdf"); expect(r.body.data.version).toBe("v1");
  expect(f.documents.records[0]!.file_versions?.[0]?.storage_key).toBe(old); expect(f.files.has(old)).toBe(true);
  expect(f.files.size).toBe(2); expect(f.queue.enqueue).not.toHaveBeenCalled();
});

test("resubmit validates authentication, ownership, current state, input and missing resources", async () => {
  const f=await rejectedFixture();
  expect((await f.resend(null)).status).toBe(401);
  expect((await f.resend(f.otherToken)).status).toBe(404);
  expect((await f.resend(f.adminToken)).status).toBe(404);
  expect((await f.resend(f.userToken,new Date(0).toISOString())).status).toBe(409);
  expect((await f.resend().field("status","READY")).status).toBe(400);
  expect((await f.resend().attach("file",Buffer.from("fake"),{filename:"bad.pdf",contentType:"application/pdf"})).status).toBe(415);
  expect((await request(f.app).post("/api/v1/document-submissions/64c000000000000000000099/resubmit").set("authorization",`Bearer ${f.userToken}`).field("expected_updated_at",f.d.updated_at).field("title","Test").field("document_code","SUB-MISSING").field("category_id",category).field("department_id",department).field("access_level","PUBLIC")).status).toBe(404);
  expect(f.files.size).toBe(1); expect(f.queue.enqueue).not.toHaveBeenCalled();
});

test("resubmit loses CAS after file save: orphan replacement is removed and rejected original retained", async () => {
  const f=await rejectedFixture();
  jest.spyOn(f.documents,"updateSubmission").mockResolvedValueOnce(null);
  const r=await f.resend().attach("file",Buffer.from("%PDF-1.7 conflict"),{filename:"conflict.pdf",contentType:"application/pdf"});
  expect(r.status).toBe(409); expect(f.files.size).toBe(1); expect(f.documents.records[0]!.status).toBe("REJECTED");
});

test("concurrent resubmission commits once, and locked owners cannot commit a replacement after I/O",async()=>{
  const f=await rejectedFixture();
  const results=await Promise.all([f.resend(),f.resend()]);expect(results.map(r=>r.status).sort()).toEqual([200,409]);
  expect(f.documents.records[0]!.submission_history?.filter(e=>e.action==="RESUBMITTED")).toHaveLength(1);
  const g=await rejectedFixture(),save=g.storage.save.getMockImplementation()!;
  g.storage.save.mockImplementation(async input=>{const key=await save(input);g.user.status="LOCKED";return key;});
  const response=await g.resend().attach("file",Buffer.from("%PDF-1.7 revoked synthetic"),{filename:"revoked.pdf",contentType:"application/pdf"});
  expect(response.status).toBe(403);expect(g.files.size).toBe(1);expect(g.documents.records[0]!.status).toBe("REJECTED");
});

test("an active member submits privately, sees own queue and downloads original; processing waits for approval", async () => {
  const f = await fixture(), response = await f.upload(); expect(response.status).toBe(201);
  const d = response.body.data;
  expect(d.status).toBe("PENDING_REVIEW"); expect(d.version).toBe("v1"); expect(d.created_by).toBe(f.user.id); expect(d).not.toHaveProperty("storage_key"); expect(f.queue.enqueue).not.toHaveBeenCalled();
  const own = await request(f.app).get("/api/v1/document-submissions").set("authorization", `Bearer ${f.userToken}`);
  expect(own.body.meta.total).toBe(1);
  const other = await request(f.app).get("/api/v1/document-submissions").set("authorization", `Bearer ${f.otherToken}`);
  expect(other.body.data).toEqual([]);
  for (const path of [`/documents/${d.id}`, `/documents/${d.id}/text`, `/documents/${d.id}/download`, "/documents?status=PENDING_REVIEW"]) {
    const r = await request(f.app).get(`/api/v1${path}`).set("authorization", `Bearer ${f.otherToken}`);
    if (path.includes("?")) expect(r.body.data).toEqual([]); else expect(r.status).toBe(404);
  }
  const download = await request(f.app).get(`/api/v1/document-submissions/${d.id}/download`).set("authorization", `Bearer ${f.userToken}`);
  expect(download.status).toBe(200); expect(download.headers["cache-control"]).toContain("no-store");
  expect((await request(f.app).get(`/api/v1/document-submissions/${d.id}/download`).set("authorization", `Bearer ${f.otherToken}`)).status).toBe(404);
});

test("admin chooses final ACL and approval queues exactly once; only READY becomes consumable", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  const input = { expected_updated_at: d.updated_at, decision: "APPROVED", access_level: "RESTRICTED", allowed_user_ids: [f.user.id], allowed_department_ids: [] };
  expect((await f.action(d.id, "review", f.userToken, input)).status).toBe(403);
  expect(d.validity).toBeNull();
  const approved = await f.action(d.id, "review", f.adminToken, input);
  expect(approved.body.data.validity).toEqual({
    from: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(approved.body.data.reviewed_at)),
    until: null,
  });
  expect(approved.status).toBe(200); expect(approved.body.data.status).toBe("PENDING"); expect(approved.body.data.reviewed_by).toBe(f.admin.id);
  expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
  const tracking = await request(f.app).get("/api/v1/document-submissions").set("authorization", `Bearer ${f.userToken}`);
  expect(tracking.body.data[0]).toMatchObject({ id: d.id, status: "PENDING" });
  expect((await request(f.app).get(`/api/v1/document-submissions/${d.id}/download`).set("authorization", `Bearer ${f.userToken}`)).status).toBe(404);
  expect((await f.action(d.id, "review", f.adminToken, input)).status).toBe(409);
  const record = (await f.documents.findById(d.id))!;
  expect(new DocumentAccessService().canReadDocument(f.user, record)).toBe(false);
  record.status = "READY";
  expect(new DocumentAccessService().canReadDocument(f.user, record)).toBe(true);
  expect(new DocumentAccessService().canReadDocument(f.other, record)).toBe(false);
  const visible = await request(f.app).get(`/api/v1/documents/${d.id}`).set("authorization", `Bearer ${f.userToken}`);
  expect(visible.status).toBe(200); expect(visible.body.data).not.toHaveProperty("review_reason"); expect(visible.body.data).not.toHaveProperty("reviewed_by");
});

test("rejection requires a reason, is visible to owner, and never processes the file", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  expect((await f.action(d.id, "review", f.adminToken, { expected_updated_at: d.updated_at, decision: "REJECTED" })).status).toBe(400);
  expect((await f.action(d.id, "review", f.adminToken, { expected_updated_at: d.updated_at, decision: "REJECTED", reason: "Thiếu thông tin" })).status).toBe(200);
  const list = await request(f.app).get("/api/v1/document-submissions").set("authorization", `Bearer ${f.userToken}`);
  expect(list.body.data[0]).toMatchObject({ status: "REJECTED", review_reason: "Thiếu thông tin" }); expect(f.queue.enqueue).not.toHaveBeenCalled();
  const catalog = await request(f.app).get("/api/v1/documents?status=REJECTED").set("authorization", `Bearer ${f.adminToken}`);
  expect(catalog.status).toBe(200);
  expect(catalog.body.data).toEqual([]);
});

test("owner edits pending metadata with optimistic concurrency then withdraws; old approval is rejected", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  const input = { expected_updated_at: d.updated_at, title: "Updated", category_id: category, department_id: department, access_level: "DEPARTMENT" };
  expect((await request(f.app).patch(`/api/v1/document-submissions/${d.id}`).set("authorization", `Bearer ${f.otherToken}`).send(input)).status).toBe(404);
  const edit = await request(f.app).patch(`/api/v1/document-submissions/${d.id}`).set("authorization", `Bearer ${f.userToken}`).send(input);
  expect(edit.status).toBe(200); expect(edit.body.data.title).toBe("Updated");
  expect((await f.action(d.id, "withdraw", f.userToken, { expected_updated_at: d.updated_at })).status).toBe(409);
  expect((await f.action(d.id, "withdraw", f.userToken, { expected_updated_at: edit.body.data.updated_at })).body.data.status).toBe("WITHDRAWN");
  expect((await f.action(d.id, "review", f.adminToken, { expected_updated_at: edit.body.data.updated_at, decision: "APPROVED" })).status).toBe(409);
  expect(f.queue.enqueue).not.toHaveBeenCalled();
});

test("simultaneous approval and withdrawal have one winner and cannot enqueue a withdrawn record", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  const results = await Promise.all([f.action(d.id, "review", f.adminToken, { expected_updated_at: d.updated_at, decision: "APPROVED" }), f.action(d.id, "withdraw", f.userToken, { expected_updated_at: d.updated_at })]);
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  const record = (await f.documents.findById(d.id))!;
  expect(f.queue.enqueue).toHaveBeenCalledTimes(record.status === "PENDING" ? 1 : 0);
});

test("duplicate upload is a conflict and cleans up the newly stored orphan", async () => {
  const f = await fixture(); expect((await f.upload()).status).toBe(201); expect((await f.upload()).status).toBe(409);
  expect(f.files.size).toBe(1); expect(f.storage.delete).toHaveBeenCalledTimes(1);
});

test("unauthenticated, invalid file, invalid metadata and unknown resources are rejected", async () => {
  const f = await fixture(); expect((await f.upload(null)).status).toBe(401);
  expect((await request(f.app).get("/api/v1/document-submissions")).status).toBe(401);
  expect((await f.upload(f.userToken, Buffer.from("invalid PDF"))).status).toBe(415);
  expect((await f.upload(f.userToken, content, "text/plain", "demo.txt")).status).toBe(415);
  expect((await request(f.app).get("/api/v1/document-submissions?page=0").set("authorization", `Bearer ${f.userToken}`)).status).toBe(400);
  expect((await f.action("bad-id", "withdraw", f.userToken, { expected_updated_at: new Date().toISOString() })).status).toBe(400);
  expect((await f.action("64c000000000000000000099", "withdraw", f.userToken, { expected_updated_at: new Date().toISOString() })).status).toBe(404);
  expect(f.files.size).toBe(0);
});

test("pending submissions cannot be injected into reindex, retry, file version or metadata-admin routes", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  for (const action of ["retry", "reindex", "reextract"]) expect((await request(f.app).post(`/api/v1/documents/${d.id}/process/${action}`).set("authorization", `Bearer ${f.userToken}`)).status).toBe(403);
  expect((await request(f.app).patch(`/api/v1/documents/${d.id}`).set("authorization", `Bearer ${f.userToken}`).send({ title: "Bypass" })).status).toBe(403);
  expect((await request(f.app).post(`/api/v1/documents/${d.id}/versions`).set("authorization", `Bearer ${f.adminToken}`).field("version", "2").field("expected_updated_at", d.updated_at).attach("file", content, { filename: "new.pdf", contentType: "application/pdf" })).status).toBe(404);
});

test("revoked sessions cannot submit and approval persists PENDING during a queue outage", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  f.user.token_version += 1; expect((await f.upload()).status).toBe(401);
  f.queue.enqueue.mockRejectedValueOnce(new Error("QUEUE_DOWN"));
  const result = await f.action(d.id, "review", f.adminToken, { expected_updated_at: d.updated_at, decision: "APPROVED" });
  expect(result.status).toBe(200); expect(result.body.data.status).toBe("PENDING"); expect(f.files.size).toBe(1);
});

test("per-account upload rate limit applies before file storage", async () => {
  const f = await fixture();
  for (let i = 0; i < 10; i++) await f.upload(f.userToken, Buffer.from("invalid"));
  expect((await f.upload()).status).toBe(429); expect(f.storage.save).not.toHaveBeenCalled();
});

test("an approved upload's owner cannot bypass current ACL through submission download", async () => {
  const f = await fixture(), d = (await f.upload()).body.data;
  await f.action(d.id, "review", f.adminToken, { expected_updated_at: d.updated_at, decision: "APPROVED", access_level: "RESTRICTED", allowed_user_ids: [f.other.id] });
  const record = (await f.documents.findById(d.id))!; record.status = "READY";
  expect((await request(f.app).get(`/api/v1/document-submissions/${d.id}/download`).set("authorization", `Bearer ${f.userToken}`)).status).toBe(404);
  expect((await request(f.app).get("/api/v1/document-submissions").set("authorization", `Bearer ${f.userToken}`)).body.data).toEqual([]);
});

test("oversized uploads, spoofed actor/status and inactive master metadata are rejected", async () => {
  const f = await fixture(); expect((await f.upload(f.userToken, Buffer.alloc(1001))).status).toBe(413);
  const send = (extra: string, value: string, categoryId = category) => request(f.app).post("/api/v1/document-submissions").set("authorization", `Bearer ${f.userToken}`).field("title", "Demo").field("document_code", "SUB-DEMO").field("category_id", categoryId).field("department_id", department).field("access_level", "PUBLIC").field(extra, value).attach("file", content, { filename: "demo.pdf", contentType: "application/pdf" });
  expect((await send("status", "READY")).status).toBe(400); expect((await send("created_by", f.admin.id)).status).toBe(400);
  expect((await send("description", "Demo", "64d000000000000000000099")).status).toBe(400);
  expect(f.files.size).toBe(0);
});

test("requires metadata fields and generates the code when omitted", async () => {
  const f = await fixture();
  const required = { title: "Synthetic document", category_id: category, department_id: department };
  const submit = (fields: Record<string, string>) => request(f.app).post("/api/v1/document-submissions")
    .set("authorization", `Bearer ${f.userToken}`).field(fields).field("access_level", "PUBLIC")
    .attach("file", content, { filename: "demo.pdf", contentType: "application/pdf" });
  for (const name of Object.keys(required)) {
    const fields = Object.fromEntries(Object.entries(required).filter(([key]) => key !== name));
    const result = await submit(fields);
    expect(result.status).toBe(400);
    expect(result.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: name })]));
  }
  expect((await submit({ ...required, document_code: "   " })).status).toBe(400);
  expect(f.storage.save).not.toHaveBeenCalled();
  const created = await submit(required);
  expect(created.status).toBe(201);
  expect(created.body.data.document_code).toMatch(/^DEMO-\d{8}-\d{6}-\d{3}$/u);
});

test("a session revoked during storage I/O cannot commit a submission and the new file is cleaned", async () => {
  const f = await fixture(), save = f.storage.save.getMockImplementation()!;
  f.storage.save.mockImplementationOnce(async input => { const key = await save(input); f.user.token_version += 1; return key; });
  expect((await f.upload()).status).toBe(403);
  expect(f.documents.records).toHaveLength(0); expect(f.files.size).toBe(0); expect(f.queue.enqueue).not.toHaveBeenCalled();
});

test.each([["notes.txt", "text/plain", "TXT"], ["notes.md", "text/plain", "MD"], ["notes.md", "text/markdown", "MD"], ["notes.md", "application/octet-stream", "MD"]])("accepts UTF-8 %s through the same private submission/approval workflow (%s)", async (name, mime, type) => {
  const f = await fixture();
  const result = await f.upload(f.userToken, Buffer.from("# Hướng dẫn\n\nNội dung tài liệu UTF-8."), mime, name);
  expect(result.status).toBe(201); expect(result.body.data).toMatchObject({ file_type: type, version: "v1", status: "PENDING_REVIEW" });
  expect(result.body.data.mime_type).toBe(type === "MD" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8");
  expect(f.queue.enqueue).not.toHaveBeenCalled();
  const approved = await f.action(result.body.data.id, "review", f.adminToken, { expected_updated_at: result.body.data.updated_at, decision: "APPROVED" });
  expect(approved.status).toBe(200); expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
});

test.each([[Buffer.from([0xff, 0xfe]), "notes.txt", "text/plain"], [Buffer.from("abc\0def"), "notes.md", "text/markdown"], [Buffer.from("text"), "script.html", "text/plain"]])("rejects malformed/binary/spoofed text uploads %#", async (content, name, mime) => {
  const f = await fixture();
  expect((await f.upload(f.userToken, Buffer.from(content as Buffer), mime as string, name as string)).status).toBe(415);
  expect(f.files.size).toBe(0);
});
