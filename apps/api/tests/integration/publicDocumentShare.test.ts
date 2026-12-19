import bcrypt from "bcrypt";
import request from "supertest";
import { ObjectId } from "mongodb";
import { createApp } from "../../src/app";
import { PublicDocumentShareService } from "../../src/domain/publicShares/PublicDocumentShareService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { DocumentListFilter, DocumentRecord, DocumentRepository } from "../../src/domain/documents/types";
import type { ProcessingRepository } from "../../src/domain/processing/types";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository, PublicShareApproval } from "../../src/domain/publicShares/types";
import type { DocumentRelationRecord, RelationRepository } from "../../src/domain/relations/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";
import { InMemoryDocumentAudio } from "../helpers/inMemoryDocumentAudio";
import { AudioSpeechProvider } from "../../src/infrastructure/speech/AudioSpeechProvider";
import { ElevenLabsSpeechError, ElevenLabsSpeechProvider } from "../../src/infrastructure/elevenlabs/ElevenLabsSpeechProvider";
import type { SpeechProvider } from "../../src/infrastructure/elevenlabs/SpeechProvider";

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
  async findActiveByDocumentIds(documentIds: string[]) { return this.records.filter((share) => share.active && documentIds.includes(share.document_id)); }
  records: PublicDocumentShareRecord[] = [];
  async ensureIndexes() {}
  async findActiveByDocumentId(documentId: string) { return this.records.find((share) => share.document_id === documentId && share.active) ?? null; }
  async findActiveByTokenHash(tokenHash: string) { return this.records.find((share) => share.token_hash === tokenHash && share.active) ?? null; }
  async findByCodeOrTokenHash(code: string, tokenHash: string) { return this.records.find((share) => share.short_code === code || share.token_hash === tokenHash) ?? null; }
  async listRecent(limit: number, createdBy?: string) { return this.records.filter((share) => !createdBy || share.created_by === createdBy).slice().sort((a, b) => b.created_at.getTime() - a.created_at.getTime()).slice(0, limit); }
  async createActive(documentId: string, tokenHash: string, shortCode: string, actorId: string, createdAt: Date, allowDownload: boolean, expiresAt?: Date, allowAudio = false, allowAudioDownload = false, allowOriginalView = allowDownload, publication?: PublicShareApproval) {
    if (await this.findActiveByDocumentId(documentId)) return null;
    const share = { id: new ObjectId().toHexString(), document_id: documentId, token_hash: tokenHash, short_code: shortCode, active: true, allow_download: allowDownload, allow_original_view: allowOriginalView, allow_audio: allowAudio, allow_audio_download: allowAudioDownload, expires_at: expiresAt, created_by: actorId, created_at: createdAt, publication };
    this.records.push(share); return share;
  }
  async updateActive(documentId: string, allowDownload: boolean, expiresAt?: Date, allowAudio = false, allowAudioDownload = false, allowOriginalView = allowDownload, publication?: PublicShareApproval, expectedShareId?: string) { const share = await this.findActiveByDocumentId(documentId); if (!share || (expectedShareId && share.id !== expectedShareId)) return null; share.allow_download = allowDownload; share.allow_original_view = allowOriginalView; share.allow_audio = allowAudio; share.allow_audio_download = allowAudioDownload; share.expires_at = expiresAt; share.publication = publication; return share; }
  async revokeActive(documentId: string, actorId: string, revokedAt: Date, expectedShareId?: string) { const share = await this.findActiveByDocumentId(documentId); if (!share || (expectedShareId && share.id !== expectedShareId)) return false; share.active = false; share.revoked_by = actorId; share.revoked_at = revokedAt; return true; }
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

async function fixture(withAudio = false, multiEngine = false, speechOverride?: SpeechProvider) {
  const now = new Date("2026-09-21T08:00:00.000Z");
  const users: UserRecord[] = [
    { id: adminId, username: "admin", password_hash: await bcrypt.hash("AdminPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: userId, username: "user", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User", role: "USER", department_id: departmentId, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const base: DocumentRecord = { id: "64d000000000000000000001", document_code: "QT-01", title: "Quy trình công khai", description: "Bản chỉ đọc", original_file_name: "private.pdf", storage_key: "secret-storage-key", file_type: "PDF", mime_type: "application/pdf", file_size: 999, checksum_sha256: "secret-checksum", category_id: categoryId, department_id: departmentId, access_level: "RESTRICTED", allowed_department_ids: [], allowed_user_ids: [userId], version: "1.0", status: "READY", processing_attempts: 1, chunk_count: 2, ai_summary: "Tóm tắt an toàn cho người xem.", ai_summary_status: "READY", ai_summary_updated_at: now, created_by: adminId, created_at: now, updated_at: now };
  const pending = { ...base, id: "64d000000000000000000002", title: "Chưa sẵn sàng", status: "PENDING" as const };
  const linked = { ...base, id: "64d000000000000000000003", document_code: "PRIVATE-02", title: "Tài liệu đích riêng tư", description: "Tóm tắt không được rò rỉ", allowed_user_ids: [] };
  const documents = new Documents([base, pending, linked]);
  const shares = new PublicShares();
  const relations = new Relations();
  const audits = new InMemoryAudits();
  const processing = { getRawText: async (documentId: string) => documentId === base.id ? "Nội dung đã được phép công khai." : null, getStructuredDocument: async () => withAudio ? { documentId: base.id, type: "structured_document", parserVersion: "2", revision: 0, pages: [{ pageNumber: 1, elements: [{ id: "e1", type: "paragraph", text: "Nội dung đã được phép công khai.", order: 0 }] }] } : null } as unknown as ProcessingRepository;
  const storage = { save: async () => "unused", read: async () => Buffer.from("original"), delete: async () => undefined };
  const converter = { convert: jest.fn(async (_content: Buffer, _type: DocumentRecord["file_type"]) => Buffer.from("%PDF-rendition")) };
  const audioRepository = new InMemoryDocumentAudio();
  const provider = { model: "test-model", voiceId: "test-voice", voices: [{ id: "test-voice", name: "Giọng thử" }], synthesize: jest.fn(async () => ({ audioBase64: "WA==", contentType: "audio/mpeg", alignment: { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [2] } })) };
  const speechProvider = speechOverride ?? (multiEngine ? new AudioSpeechProvider([{ id: "elevenlabs", name: "ElevenLabs", provider }]) : provider);
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentId]), audits, masterData: new InMemoryMasterData([], []), documents, relations, processingRepository: processing, publicDocumentShares: shares, storage, previewConverter: converter, documentAudio: audioRepository, speechProvider: withAudio ? speechProvider : undefined, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "admin" | "user") => (await request(app).post("/api/v1/auth/login").send({ username, password: username === "admin" ? "AdminPass123!" : "UserPass123!" })).body.data.access_token as string;
  return { app, documents, shares, relations, audits, audioRepository, provider, converter, users, storage, processing, ready: base, linked, pending, adminToken: await login("admin"), userToken: await login("user") };
}

describe("public document share", () => {
  it("edits the selected active share in place while keeping explicit approval and Admin authorization", async () => {
    const f = await fixture();
    const path = `/api/v1/documents/${f.ready.id}/public-share`;
    const headers = { Authorization: `Bearer ${f.adminToken}` };
    const publication = { approve_publication: true, expected_updated_at: f.ready.updated_at.toISOString() };
    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    const created = await request(f.app).post(path).set(headers).send({ ...publication, expires_at: expiresAt });
    expect(created.status).toBe(201);
    const status = await request(f.app).get(path).set(headers);
    const id = f.shares.records[0]!.id;
    expect(status.body.data).toMatchObject({ share_id: id, active: true, expires_at: expiresAt });
    const edit = { ...publication, expected_share_id: id, allow_download: true, expires_at: expiresAt };
    expect((await request(f.app).post(path).send(edit)).status).toBe(401);
    expect((await request(f.app).post(path).set("Authorization", `Bearer ${f.userToken}`).send(edit)).status).toBe(403);
    expect((await request(f.app).post(path).set(headers).send({ ...edit, expected_share_id: "invalid" })).status).toBe(400);
    expect((await request(f.app).post(path).set(headers).send({ ...edit, approve_publication: false })).status).toBe(400);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const saved = await request(f.app).post(path).set(headers).send(edit);
      expect(saved.status).toBe(201);
      expect(saved.body.data).toMatchObject({ short_code: created.body.data.short_code, allow_download: true, expires_at: expiresAt });
    }
    expect(f.shares.records).toHaveLength(1);
    expect((await request(f.app).get(`/api/v1/public/documents/${created.body.data.short_code}/download`)).status).toBe(200);
  });

  it.each(["revoked", "replaced", "expired", "needs approval"])("refuses to edit a share that is %s without issuing a new URL", async (change) => {
    const f = await fixture();
    const path = `/api/v1/documents/${f.ready.id}/public-share`;
    const headers = { Authorization: `Bearer ${f.adminToken}` };
    const publish = () => request(f.app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: f.ready.updated_at.toISOString() });
    expect((await publish()).status).toBe(201);
    const old = f.shares.records[0]!;
    if (change === "revoked" || change === "replaced") expect((await request(f.app).delete(path).set(headers)).status).toBe(204);
    if (change === "replaced") expect((await publish()).status).toBe(201);
    if (change === "expired") old.expires_at = new Date(Date.now() - 1000);
    if (change === "needs approval") old.publication = undefined;
    const snapshot = f.shares.records.map(record => ({ ...record }));
    const denied = await request(f.app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: f.ready.updated_at.toISOString(), expected_share_id: old.id, allow_download: true });
    expect(denied.status).toBe(409);
    expect(denied.body.error.code).toBe("SHARE_CONFLICT");
    expect(f.shares.records).toEqual(snapshot);
  });

  it.each([adminId, userId])("blocks every anonymous route for unapproved legacy links, including ones created by %s", async creator => {
    const f = await fixture(), code = "legacy-unapproved-code-1234";
    const read = jest.spyOn(f.storage, "read");
    f.shares.records.push({ id: new ObjectId().toHexString(), document_id: f.ready.id, token_hash: "legacy", short_code: code, active: true, allow_download: true, allow_audio: true, allow_audio_download: true, created_by: creator, created_at: new Date() });
    for (const suffix of ["", "/download", "/original", "/media/pdf-page-1", "/audio/00000000-0000-4000-8000-000000000001/sections/0"]) {
      const r = await request(f.app).get(`/api/v1/public/documents/${code}${suffix}`);
      expect(r.status).toBe(410); expect(r.body.error.code).toBe("SHARE_APPROVAL_REQUIRED"); expect(r.body).not.toHaveProperty("data");
    }
    expect(read).not.toHaveBeenCalled();
    const status = await request(f.app).get(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization", `Bearer ${f.adminToken}`);
    expect(status.body.data).toMatchObject({ active: true, approval_required: true, short_code: null });
  });

  it("explicit Admin review of a legacy link rotates its code and permanently revokes the old code", async () => {
    const f = await fixture(), code = "legacy-rotate-code-123456";
    f.shares.records.push({ id: new ObjectId().toHexString(), document_id: f.ready.id, token_hash: "legacy", short_code: code, active: true, allow_download: true, created_by: userId, created_at: new Date() });
    const created = await request(f.app).post(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization", `Bearer ${f.adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" });
    expect(created.status).toBe(201); expect(created.body.data.short_code).not.toBe(code);
    expect((await request(f.app).get(`/api/v1/public/documents/${code}`)).status).toBe(410);
    expect((await request(f.app).get(`/api/v1/public/documents/${created.body.data.short_code}`)).status).toBe(200);
    expect(f.shares.records).toHaveLength(2); expect(f.shares.records[0]!.active).toBe(false);
    expect(f.shares.records[1]!.publication).toMatchObject({ policy_version: 1, approved_by: adminId, approver_token_version: 0 });
  });

  it.each(["acl", "file", "content", "title"])("invalidates old publication when %s changes and requires a new approval/code", async change => {
    const f = await fixture();
    const publish = () => request(f.app).post(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization", `Bearer ${f.adminToken}`).send({ approve_publication: true, expected_updated_at: f.ready.updated_at.toISOString() });
    const old = (await publish()).body.data.short_code;
    if (change === "acl") { f.ready.allowed_user_ids = []; f.ready.allowed_department_ids = [departmentId]; }
    if (change === "file") f.ready.file_revision = 1;
    if (change === "content") f.ready.content_revision = 1;
    if (change === "title") f.ready.title = "Đã đổi tên";
    f.ready.updated_at = new Date(f.ready.updated_at.getTime() + 1);
    const denied = await request(f.app).get(`/api/v1/public/documents/${old}`); expect(denied.status).toBe(410);
    const again = await publish(); expect(again.status).toBe(201); expect(again.body.data.short_code).not.toBe(old);
    expect((await request(f.app).get(`/api/v1/public/documents/${old}`)).status).toBe(410);
    expect((await request(f.app).get(`/api/v1/public/documents/${again.body.data.short_code}`)).status).toBe(200);
  });

  it.each(["locked", "demoted", "token_changed"])("blocks anonymous viewing after the approving Admin is %s", async change => {
    const f = await fixture();
    const created = await request(f.app).post(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization", `Bearer ${f.adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" });
    if (change === "locked") f.users[0]!.status = "LOCKED";
    if (change === "demoted") f.users[0]!.role = "USER";
    if (change === "token_changed") f.users[0]!.token_version++;
    const r = await request(f.app).get(`/api/v1/public/documents/${created.body.data.short_code}`);
    expect(r.status).toBe(410); expect(r.body).not.toHaveProperty("data");
  });

  it("requires explicit true approval and rejects forged publication metadata and query overrides", async () => {
    const f = await fixture(), path = `/api/v1/documents/${f.ready.id}/public-share`;
    for (const body of [{}, { approve_publication: false }, { approve_publication: "true" }, { approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", publication: { approved_by: adminId } }]) {
      expect((await request(f.app).post(path).set("Authorization", `Bearer ${f.adminToken}`).send(body)).status).toBe(400);
    }
    expect((await request(f.app).post(`${path}?force=true`).set("Authorization", `Bearer ${f.adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" })).status).toBe(400);
    expect(f.shares.records).toHaveLength(0);
  });

  it("requires the Admin-reviewed source timestamp and refuses a stale approval snapshot",async()=>{
    const f=await fixture(),path=`/api/v1/documents/${f.ready.id}/public-share`,headers={Authorization:`Bearer ${f.adminToken}`};
    expect((await request(f.app).post(path).set(headers).send({approve_publication:true})).status).toBe(400);
    const status=await request(f.app).get(path).set(headers);expect(status.body.data.document_access_level).toBe("RESTRICTED");
    f.ready.updated_at=new Date(f.ready.updated_at.getTime()+1);
    expect((await request(f.app).post(path).set(headers).send({approve_publication:true,expected_updated_at:status.body.data.document_updated_at})).status).toBe(409);
    expect(f.shares.records).toHaveLength(0);
  });

  it("rechecks revocation and download grants after asynchronous source reads", async () => {
    const f = await fixture(), created = await request(f.app).post(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization", `Bearer ${f.adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: true });
    const path = `/api/v1/public/documents/${created.body.data.short_code}`;
    jest.spyOn(f.processing, "getRawText").mockImplementationOnce(async () => { f.shares.records[0]!.active = false; return "SENSITIVE_DO_NOT_RETURN"; });
    const r = await request(f.app).get(path); expect(r.status).toBe(410); expect(JSON.stringify(r.body)).not.toContain("SENSITIVE_DO_NOT_RETURN");
    f.shares.records[0]!.active = true;
    jest.spyOn(f.storage, "read").mockImplementationOnce(async () => { f.shares.records[0]!.allow_download = false; return Buffer.from("PRIVATE_ORIGINAL"); });
    const download = await request(f.app).get(`${path}/download`); expect(download.status).toBe(410); expect(download.text).not.toContain("PRIVATE_ORIGINAL");
  });

  it("does not approve a link if Admin privilege is removed during creation", async () => {
    const f = await fixture();
    jest.spyOn(f.shares, "findActiveByDocumentId").mockImplementationOnce(async () => { f.users[0]!.role = "USER"; return null; });
    const r = await request(f.app).post(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization", `Bearer ${f.adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" });
    expect(r.status).toBe(403); expect(f.shares.records).toHaveLength(0);
  });

  it("approved-share lookup used by RAG excludes legacy, stale and withdrawn approvals", async()=>{
    const f=await fixture();
    const service=new PublicDocumentShareService(f.shares,f.documents,f.processing,f.storage,undefined,undefined,undefined,new InMemoryUsers(f.users));
    f.shares.records.push({id:new ObjectId().toHexString(),document_id:f.linked.id,token_hash:"legacy",active:true,allow_download:false,created_by:adminId,created_at:new Date()});
    const created=await request(f.app).post(`/api/v1/documents/${f.ready.id}/public-share`).set("Authorization",`Bearer ${f.adminToken}`).send({approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z"});expect(created.status).toBe(201);
    expect((await service.findValidShares([f.ready.id,f.linked.id])).map(s=>s.document_id)).toEqual([f.ready.id]);
    f.users[0]!.token_version++;
    expect(await service.findValidShares([f.ready.id,f.linked.id])).toEqual([]);
  });

  it("a relation target that loses approval is redacted without exposing its title or URL",async()=>{
    const f=await fixture();f.relations.records.push({id:new ObjectId().toHexString(),source_document_id:f.ready.id,target_document_id:f.linked.id,relation_type:"RELATED",created_by:adminId,created_at:new Date()} as DocumentRelationRecord);
    const publish=(id:string)=>request(f.app).post(`/api/v1/documents/${id}/public-share`).set("Authorization",`Bearer ${f.adminToken}`).send({approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z"});
    const source=await publish(f.ready.id),target=await publish(f.linked.id);expect(target.status).toBe(201);
    f.linked.updated_at=new Date(f.linked.updated_at.getTime()+1);
    const response=await request(f.app).get(`/api/v1/public/documents/${source.body.data.short_code}`);expect(response.status).toBe(200);
    expect(response.body.data.relations[0]).toMatchObject({requires_login:true});expect(JSON.stringify(response.body)).not.toContain(f.linked.title);expect(JSON.stringify(response.body)).not.toContain(target.body.data.short_code);
  });
  it.each(["PUBLIC", "DEPARTMENT", "RESTRICTED"] as const)("requires explicit Admin publication for %s documents", async accessLevel => {
    const { app, ready, userToken, adminToken } = await fixture();
    ready.access_level = accessLevel;
    const path = `/api/v1/documents/${ready.id}/public-share`;
    const headers = { Authorization: `Bearer ${adminToken}` };
    expect((await request(app).post(path).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" })).status).toBe(403);
    expect((await request(app).post(path).set(headers).send({})).status).toBe(400);
    const created = await request(app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
    expect(created.status).toBe(201);
    const publicPath = `/api/v1/public/documents/${created.body.data.short_code}`;
    // A valid public link is an explicit anonymous grant, independent of internal ACL.
    expect((await request(app).get(publicPath)).status).toBe(200);
    expect((await request(app).get(`${publicPath}/download`)).status).toBe(403);
    expect((await request(app).delete(path).set(headers)).status).toBe(204);
    expect((await request(app).get(publicPath)).status).toBe(410);
    if (accessLevel === "RESTRICTED") ready.allowed_user_ids = [];
    else if (accessLevel === "DEPARTMENT") ready.department_id = "64b000000000000000000099";
    else ready.status = "PENDING";
    expect((await request(app).post(path).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" })).status).toBe(403);
  });
  it("API shutdown cancels and drains a background audio request without publishing a playlist", async () => {
    let started!: () => void, cancelled = false;
    const entered = new Promise<void>(resolve => { started = resolve; });
    const speech: SpeechProvider = { model: "local", voiceId: "vi", voices: [{ id: "vi", name: "Local" }], synthesize: (_text, _voice, signal) => new Promise((_resolve, reject) => { signal!.addEventListener("abort", () => { cancelled = true; reject(new Error("cancelled")); }, { once: true }); started(); }) };
    const { app, ready, audioRepository, adminToken } = await fixture(true, false, speech);
    expect((await request(app).post(`/api/v1/documents/${ready.id}/audio`).set("authorization", `Bearer ${adminToken}`).send({})).status).toBe(202);
    await entered; await app.locals.stopDocumentAudio();
    expect(cancelled).toBe(true); expect((await audioRepository.find(ready.id))?.status).toBe("FAILED");
    expect((await audioRepository.find(ready.id))?.sections).toEqual([]);
  });
  it("a manager locked during synthesis cannot save the generated section or continue the next one", async () => {
    let release!: () => void, started!: () => void;
    const entered = new Promise<void>(resolve => { started = resolve; }), held = new Promise<void>(resolve => { release = resolve; });
    const synthesize = jest.fn(async () => { started(); await held; return { audioBase64: "WA==", contentType: "audio/wav", durationSeconds: 1, alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } }; });
    const speech = { model: "local", voiceId: "vi", voices: [{ id: "vi", name: "Local" }], synthesize };
    const { app, ready, users, audioRepository, adminToken } = await fixture(true, false, speech);
    try {
      expect((await request(app).post(`/api/v1/documents/${ready.id}/audio`).set("authorization", `Bearer ${adminToken}`).send({})).status).toBe(202);
      await entered; users[0]!.status = "LOCKED"; release();
      for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status === "PROCESSING"; i++) await new Promise<void>(resolve => setImmediate(resolve));
      expect((await audioRepository.find(ready.id))?.status).toBe("FAILED"); expect((await audioRepository.find(ready.id))?.sections).toEqual([]);
      expect(synthesize).toHaveBeenCalledTimes(1);
    } finally { release(); await app.locals.stopDocumentAudio(); }
  });
  it("returns persisted generation progress only to Admin, with existing validation and access checks", async () => {
    const { app, ready, linked, adminToken, userToken, provider, audioRepository } = await fixture(true);
    let release!: () => void; const pending = new Promise<void>((resolve) => { release = resolve; });
    const original = provider.synthesize.getMockImplementation()!;
    provider.synthesize.mockImplementation(async () => { await pending; return original(); });
    const path = `/api/v1/documents/${ready.id}/audio`; const adminHeaders = { Authorization: `Bearer ${adminToken}` }; const userHeaders = { Authorization: `Bearer ${userToken}` };
    try {
      const accepted = await request(app).post(path).set(adminHeaders).send({});
      expect(accepted.status).toBe(202);
      expect(accepted.body.data.generation_progress).toEqual({ completed_sections: 0, total_sections: 2 });
      const status = await request(app).get(path).set(adminHeaders);
      expect(status.body.data.audio.generation_progress).toEqual({ completed_sections: 0, total_sections: 2 });
      expect(status.body.data.audio.sections).toEqual([]);
      expect((await request(app).get(path).set(userHeaders)).body.data.audio).not.toHaveProperty("generation_progress");
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get('/api/v1/documents/invalid/audio').set(adminHeaders)).status).toBe(400);
      expect((await request(app).get(`/api/v1/documents/${linked.id}/audio`).set(userHeaders)).status).toBe(404);
      expect((await request(app).post(path).set(userHeaders).send({})).status).toBe(403);
      expect((await request(app).post(path).set(adminHeaders).send({})).status).toBe(409);
    } finally { release(); }
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    expect((await request(app).get(path).set(adminHeaders)).body.data.audio).not.toHaveProperty("generation_progress");
    expect(provider.synthesize).toHaveBeenCalledTimes(2);
  });
  it("keeps VieNeu generation Admin-only and status/playback independent of synthesis", async () => {
    const synthesize = jest.fn(async () => ({ audioBase64: "WA==", contentType: "audio/mpeg", alignment: { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [2] } }));
    const composite = new AudioSpeechProvider([{ id: "vieneu", name: "VieNeu CPU", provider: { model: "nano", voiceId: "vi", voices: [{ id: "vi", name: "Nano" }], synthesize } }]);
    const { app, ready, linked, adminToken, userToken, audioRepository } = await fixture(true, false, composite);
    const path = `/api/v1/documents/${ready.id}/audio`; const adminHeaders = { Authorization: `Bearer ${adminToken}` }; const userHeaders = { Authorization: `Bearer ${userToken}` };
    const catalogue = await request(app).get(path).set(adminHeaders);
    expect(catalogue.status).toBe(200); expect(JSON.stringify(catalogue.body)).toContain("vieneu__vi");
    expect((await request(app).post(path).send({ voice_id: "vieneu__vi" })).status).toBe(401);
    expect((await request(app).post(path).set(userHeaders).send({ voice_id: "vieneu__vi" })).status).toBe(403);
    expect((await request(app).post(path).set(adminHeaders).send({ voice_id: 123 })).status).toBe(400);
    expect((await request(app).post(path).set(adminHeaders).send({ voice_id: "unknown" })).status).toBe(409);
    for (const voice_id of ["elevenlabs__retired", "piper__retired"]) {
      expect((await request(app).post(path).set(adminHeaders).send({ voice_id })).status).toBe(409);
    }
    expect((await request(app).post(`/api/v1/documents/${new ObjectId().toHexString()}/audio`).set(adminHeaders).send({})).status).toBe(404);
    expect((await request(app).get(`/api/v1/documents/${linked.id}/audio`).set(userHeaders)).status).toBe(404);
    expect(synthesize).not.toHaveBeenCalled();
    const accepted = await request(app).post(path).set(adminHeaders).send({ voice_id: "vieneu__vi" });
    expect(accepted.status).toBe(202);
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    const calls = synthesize.mock.calls.length; expect(calls).toBeGreaterThan(0);
    expect((await request(app).get(path).set(userHeaders)).body.data.audio.status).toBe("READY");
    expect((await request(app).get(`${path}/${accepted.body.data.id}/sections/0`).set(userHeaders)).status).toBe(200);
    await request(app).post(path).set(adminHeaders).send({ voice_id: "vieneu__vi" });
    expect(synthesize).toHaveBeenCalledTimes(calls);
  });
  it("plays the saved prefix after quota failure with the existing authentication, ACL and public grant checks", async () => {
    const { app, ready, linked, adminToken, userToken, audioRepository, provider, shares } = await fixture(true);
    provider.synthesize.mockImplementationOnce(provider.synthesize.getMockImplementation()!).mockRejectedValueOnce(new ElevenLabsSpeechError("quota_exceeded"));
    const path = `/api/v1/documents/${ready.id}/audio`;
    const adminHeaders = { Authorization: `Bearer ${adminToken}` }; const userHeaders = { Authorization: `Bearer ${userToken}` };
    const accepted = await request(app).post(path).set(adminHeaders).send({});
    expect(accepted.status).toBe(202);
    for (let i = 0; i < 50 && !["READY", "FAILED"].includes((await audioRepository.find(ready.id))?.status ?? ""); i++) await new Promise<void>((resolve) => setImmediate(resolve));
    const state = await request(app).get(path).set(userHeaders);
    expect(state.body.data.audio).toMatchObject({ id: accepted.body.data.id, status: "READY", is_partial: true, duration_seconds: 2 });
    expect(state.body.data.audio.sections).toHaveLength(1);
    const section = `${path}/${accepted.body.data.id}/sections/0`;
    expect((await request(app).get(section).set(userHeaders)).status).toBe(200);
    expect((await request(app).get(section)).status).toBe(401);
    expect((await request(app).get(`${path}/${accepted.body.data.id}/sections/1`).set(userHeaders)).status).toBe(404);
    expect((await request(app).get(`${path}/${accepted.body.data.id}/sections/invalid`).set(userHeaders)).status).toBe(400);
    expect((await request(app).get(`/api/v1/documents/${linked.id}/audio/${accepted.body.data.id}/sections/0`).set(userHeaders)).status).toBe(404);
    expect((await request(app).post(path).set(userHeaders).send({ regenerate: true })).status).toBe(403);
    const share = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set(adminHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true });
    expect(share.status).toBe(201);
    const token = share.body.data.short_code;
    const publicPath = `/api/v1/public/documents/${token}`;
    expect((await request(app).get(publicPath)).body.data.audio).toMatchObject({ is_partial: true, status: "READY" });
    const publicSection = `${publicPath}/audio/${accepted.body.data.id}/sections/0`;
    expect((await request(app).get(publicSection)).status).toBe(200);
    expect(provider.synthesize).toHaveBeenCalledTimes(2);
    shares.records[0]!.allow_audio = false;
    expect((await request(app).get(publicSection)).status).toBe(403);
  });
  it("reports ElevenLabs quota errors through generation status without exposing upstream secrets", async () => {
    let exhausted = false;
    const upstream = jest.fn(async () => exhausted
      ? new Response(JSON.stringify({ detail: { status: "quota_exceeded", message: "You have 8 credits remaining, while 9 credits are required. secret-key full private text" } }), { status: 401 })
      : new Response(JSON.stringify({ audio_base64: "WA==", alignment: { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [2] } }), { status: 200 }));
    const eleven = new ElevenLabsSpeechProvider({ apiBaseUrl: "https://api.elevenlabs.io/", apiKey: "secret-key", voiceId: "voice", voices: [{ id: "voice", name: "Giọng thử" }], model: "eleven_v4", outputFormat: "mp3_44100_128", timeoutMs: 1000 }, upstream as typeof fetch);
    const composite = new AudioSpeechProvider([{ id: "elevenlabs", name: "ElevenLabs", provider: eleven }]);
    const { app, ready, adminToken, userToken, audioRepository } = await fixture(true, false, composite);
    const path = `/api/v1/documents/${ready.id}/audio`; const headers = { Authorization: `Bearer ${adminToken}` };
    const old = await request(app).post(path).set(headers).send({});
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    exhausted = true;
    expect((await request(app).post(path).set(headers).send({ regenerate: true })).status).toBe(202);
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "FAILED"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    const state = await request(app).get(path).set(headers);
    expect(state.body.data.audio).toMatchObject({ status: "FAILED", error: expect.stringContaining("Hạn mức") });
    expect(state.body.data.audio.error).toContain("còn 8 credit, yêu cầu cần 9 credit");
    expect(JSON.stringify(state.body)).not.toContain("secret-key");
    expect(JSON.stringify(state.body)).not.toContain("full private text");
    expect(state.body.data.versions.map((version: { id: string }) => version.id)).toEqual([old.body.data.id]);
    expect((await request(app).get(`${path}/${old.body.data.id}/sections/0`).set("Authorization", `Bearer ${userToken}`)).status).toBe(200);
  });
  it("retains old audio after regeneration and permits only Admin to delete a selected version", async () => {
    const { app, ready, linked, adminToken, userToken, audioRepository } = await fixture(true);
    const path = `/api/v1/documents/${ready.id}/audio`;
    const adminHeaders = { Authorization: `Bearer ${adminToken}` }; const userHeaders = { Authorization: `Bearer ${userToken}` };
    const first = await request(app).post(path).set(adminHeaders).send({});
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    const second = await request(app).post(path).set(adminHeaders).send({ regenerate: true });
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    const oldPath = `${path}/${first.body.data.id}`;
    expect((await request(app).get(path).set(userHeaders)).body.data.versions.map((item: { id: string }) => item.id)).toEqual([second.body.data.id, first.body.data.id]);
    expect((await request(app).get(`${oldPath}/sections/0`).set(userHeaders)).status).toBe(200);
    expect((await request(app).delete(oldPath)).status).toBe(401);
    expect((await request(app).delete(oldPath).set(userHeaders)).status).toBe(403);
    expect((await request(app).delete(`${path}/bad-id`).set(adminHeaders)).status).toBe(400);
    expect((await request(app).delete(`${oldPath}?unexpected=1`).set(adminHeaders)).status).toBe(400);
    expect((await request(app).delete(`/api/v1/documents/${linked.id}/audio/${first.body.data.id}`).set(userHeaders)).status).toBe(403);
    expect((await request(app).delete(`/api/v1/documents/64d000000000000000000099/audio/${first.body.data.id}`).set(adminHeaders)).status).toBe(404);
    expect((await request(app).delete(oldPath).set(adminHeaders)).status).toBe(204);
    expect((await request(app).delete(oldPath).set(adminHeaders)).status).toBe(404);
    expect((await request(app).get(`${oldPath}/sections/0`).set(userHeaders)).status).toBe(404);
    expect((await request(app).get(`${path}/${second.body.data.id}/sections/0`).set(userHeaders)).status).toBe(200);
  });
  it("creates a stored ElevenLabs Audio Version through the manager-only API", async () => {
    const { app, ready, adminToken, userToken, audioRepository, provider } = await fixture(true, true);
    const path = `/api/v1/documents/${ready.id}/audio`;
    const settings = { voice_id: "elevenlabs__test-voice" };
    expect((await request(app).post(path).send(settings)).status).toBe(401);
    expect((await request(app).post(path).set("Authorization", `Bearer ${userToken}`).send(settings)).status).toBe(403);
    expect((await request(app).post(path).set("Authorization", `Bearer ${adminToken}`).send({ voice_id: "missing" })).status).toBe(409);
    expect((await request(app).post(path).set("Authorization", `Bearer ${adminToken}`).send(settings)).status).toBe(202);
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    expect(await audioRepository.find(ready.id)).toMatchObject({ status: "READY", voice_id: settings.voice_id });
    expect(provider.synthesize).toHaveBeenCalledWith(expect.any(String), "test-voice", expect.any(AbortSignal));
    const calls = provider.synthesize.mock.calls.length;
    await request(app).get(path).set("Authorization", `Bearer ${userToken}`);
    expect(provider.synthesize).toHaveBeenCalledTimes(calls);
    expect((await request(app).post(`/api/v1/documents/${ready.id}/speech`).set("Authorization", `Bearer ${userToken}`).send({})).status).toBe(404);
  });
  let logSpy: jest.SpyInstance;
  beforeEach(() => { logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined); });
  afterEach(() => logSpy.mockRestore());

  it("allows only the Audio manager to change listening/download grants on a user's share", async () => {
    const { app, ready, audioRepository, adminToken, userToken } = await fixture(true);
    const path = `/api/v1/documents/${ready.id}`;
    const adminHeaders = { Authorization: `Bearer ${adminToken}` }; const userHeaders = { Authorization: `Bearer ${userToken}` };
    await request(app).post(`${path}/audio`).set(adminHeaders).send({});
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    expect((await request(app).post(`${path}/public-share`).set(userHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true })).status).toBe(403);
    expect((await request(app).post(`${path}/public-share`).set(userHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z",})).status).toBe(403);
    expect((await request(app).post(`${path}/public-share`).set(adminHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true })).status).toBe(201);
    expect((await request(app).post(`${path}/public-share`).set(userHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true, allow_original_view: true })).status).toBe(403);
    expect((await request(app).post(`${path}/public-share`).set(userHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: false })).status).toBe(403);
    expect((await request(app).post(`${path}/public-share`).set(userHeaders).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true, allow_audio_download: true })).status).toBe(403);
  });

  it("requires a saved Audio Version before granting listening and preserves share permissions", async () => {
    const { app, ready, linked, adminToken, userToken, provider } = await fixture();
    const path = `/api/v1/documents/${ready.id}/public-share`;
    const headers = { Authorization: `Bearer ${adminToken}` };
    expect((await request(app).post(path).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true })).status).toBe(401);
    expect((await request(app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: "yes" })).status).toBe(400);
    expect((await request(app).post(`/api/v1/documents/${linked.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true })).status).toBe(403);
    expect((await request(app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true })).status).toBe(409);
    const created = await request(app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: false });
    expect(created.status).toBe(201);
    expect((await request(app).post(path).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: false })).status).toBe(403);
    const repeated = await request(app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: false });
    expect(repeated.body.data.short_code).toBe(created.body.data.short_code);
    const publicPath = `/api/v1/public/documents/${created.body.data.short_code}`;
    expect((await request(app).get(publicPath)).body.data).toMatchObject({ allow_audio: false, audio: null, allow_audio_download: false });
    expect((await request(app).post(`/api/v1/documents/${ready.id}/audio`).set(headers).send({})).status).toBe(503);
    await request(app).post(path).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: false });
    expect((await request(app).get(publicPath)).body.data.allow_audio).toBe(false);
    await request(app).delete(path).set(headers);
    expect((await request(app).get(publicPath)).status).toBe(410);
    expect(provider.synthesize).not.toHaveBeenCalled();
  });

  it("disables shared original previews even for legacy grants without converting Office bytes", async () => {
    const { app, ready, adminToken, converter, shares } = await fixture(); ready.file_type = "DOCX";
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_original_view: true });
    expect(created.body.data.allow_original_view).toBe(false);
    shares.records[0]!.allow_original_view = true;
    const path = `/api/v1/public/documents/${created.body.data.short_code}/original`;
    expect((await request(app).get(path)).status).toBe(403);
    expect(converter.convert).not.toHaveBeenCalled();
    shares.records[0]!.active = false;
    expect((await request(app).get(path)).status).toBe(410);
  });

  it("hides a user's managed share metadata after document access is removed", async () => {
    const { app, ready, userToken } = await fixture();
    await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z",});
    ready.allowed_user_ids = [];
    expect((await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`)).status).toBe(403);
  });

  it("separates original viewing from original download and invalidates both with share revocation", async () => {
    const { app, ready, adminToken } = await fixture();
    const path = `/api/v1/documents/${ready.id}/public-share`;
    const created = await request(app).post(path).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false, allow_original_view: true });
    expect(created.body.data.allow_original_view).toBe(false);
    const publicPath = `/api/v1/public/documents/${created.body.data.short_code}`;
    expect((await request(app).get(`${publicPath}/original`)).status).toBe(403);
    expect((await request(app).get(`${publicPath}/download`)).status).toBe(403);
    await request(app).post(path).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: true, allow_original_view: false });
    expect((await request(app).get(`${publicPath}/original`)).status).toBe(403);
    expect((await request(app).get(`${publicPath}/download`)).status).toBe(200);
    await request(app).delete(path).set("Authorization", `Bearer ${adminToken}`);
    expect((await request(app).get(`${publicPath}/original`)).status).toBe(410);
  });

  it("validates audio API authentication, manager permission, payload, path and missing resources", async () => {
    const { app, ready, pending, linked, adminToken, userToken, provider } = await fixture(true);
    const path = `/api/v1/documents/${ready.id}/audio`;
    expect((await request(app).post(path).send({})).status).toBe(401);
    expect((await request(app).post(path).set("Authorization", `Bearer ${userToken}`).send({})).status).toBe(403);
    expect((await request(app).delete(path).set("Authorization", `Bearer ${userToken}`)).status).toBe(403);
    expect((await request(app).post(path).set("Authorization", `Bearer ${adminToken}`).send({ voice_id: "" })).status).toBe(400);
    expect((await request(app).post(path).set("Authorization", `Bearer ${adminToken}`).send({ text: "injected" })).status).toBe(400);
    expect((await request(app).get("/api/v1/documents/invalid/audio").set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get(`${path}?extra=1`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get(`/api/v1/documents/${linked.id}/audio`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    expect((await request(app).get("/api/v1/documents/64d000000000000000000099/audio").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/documents/${pending.id}/audio`).set("Authorization", `Bearer ${adminToken}`).send({})).status).toBe(409);
    expect(provider.synthesize).not.toHaveBeenCalled();
  });

  it("plays stored public audio only under explicit grants and rechecks download, revision, expiry and revoke", async () => {
    const { app, ready, shares, audioRepository, provider, adminToken, userToken } = await fixture(true);
    const path = `/api/v1/documents/${ready.id}`;
    const headers = { Authorization: `Bearer ${adminToken}` };
    expect((await request(app).post(`${path}/public-share`).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true })).status).toBe(409);
    expect((await request(app).post(`${path}/public-share`).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true, allow_audio_download: true })).status).toBe(409);
    expect((await request(app).post(`${path}/public-share`).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio_download: true })).status).toBe(400);
    const generation = await request(app).post(`${path}/audio`).set(headers).send({});
    expect(generation.status).toBe(202);
    for (let i = 0; i < 50 && (await audioRepository.find(ready.id))?.status !== "READY"; i++) await new Promise<void>((resolve) => setImmediate(resolve));
    expect((await audioRepository.find(ready.id))?.status).toBe("READY");
    const again = await request(app).post(`${path}/audio`).set(headers).send({});
    expect(again.status).toBe(200); expect(again.body.data.id).toBe(generation.body.data.id);
    const created = await request(app).post(`${path}/public-share`).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: false });
    const publicPath = `/api/v1/public/documents/${created.body.data.short_code}`;
    const sectionPath = `${publicPath}/audio/${generation.body.data.id}/sections/0`;
    expect((await request(app).get(publicPath)).body.data.audio).toBeNull();
    expect((await request(app).get(sectionPath)).status).toBe(403);
    await request(app).post(`${path}/public-share`).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true });
    const view = await request(app).get(publicPath);
    expect(view.body.data.audio).toMatchObject({ status: "READY", voice_name: "Giọng thử" });
    expect(JSON.stringify(view.body.data.audio)).not.toMatch(/storage_key|document_id|created_by|source_hash/u);
    const calls = provider.synthesize.mock.calls.length;
    expect((await request(app).get(sectionPath)).status).toBe(200);
    expect((await request(app).get(sectionPath)).headers["cache-control"]).toBe("no-store");
    expect((await request(app).get(`${sectionPath}?download=1`)).status).toBe(403);
    expect((await request(app).get(`${sectionPath}?download=0`)).status).toBe(400);
    await request(app).post(`${path}/public-share`).set(headers).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_audio: true, allow_audio_download: true });
    expect((await request(app).get(`${sectionPath}?download=1`)).headers["content-disposition"]).toContain("attachment");
    expect((await request(app).get(`${path}/audio/${generation.body.data.id}/sections/0`).set("Authorization", `Bearer ${userToken}`)).status).toBe(200);
    expect(provider.synthesize).toHaveBeenCalledTimes(calls);
    ready.content_revision = 1;
    expect((await request(app).get(publicPath)).status).toBe(410);
    expect((await request(app).get(sectionPath)).status).toBe(410);
    ready.content_revision = 0;
    shares.records[0]!.expires_at = new Date(0);
    expect((await request(app).get(sectionPath)).status).toBe(410);
    shares.records[0]!.expires_at = undefined;
    await request(app).delete(`${path}/public-share`).set(headers);
    expect((await request(app).get(sectionPath)).body.error.code).toBe("REVOKED");
    expect((await request(app).delete(`${path}/audio`).set(headers)).status).toBe(204);
    expect((await request(app).delete(`${path}/audio`).set(headers)).status).toBe(204);
  });

  it("lets Admin explicitly publish a READY document and returns a minimal public read-only view", async () => {
    const { app, ready, adminToken, userToken, audits } = await fixture();
    expect((await request(app).post(`/api/v1/documents/${ready.id}/public-share`)).status).toBe(401);
    expect((await request(app).get("/api/v1/document-shares")).status).toBe(401);
    expect((await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`)).status).toBe(403);

    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
    expect(created.status).toBe(201);
    expect(created.body.data.short_code).toMatch(/^[A-Za-z0-9_-]{24}$/);
    const personal = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`);
    expect(personal.status).toBe(403);
    expect(personal.body).not.toHaveProperty("data");
    const managed = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${adminToken}`);
    expect(managed.status).toBe(200);
    expect(managed.body.data[0]).toMatchObject({ document_id: ready.id, document_title: ready.title, short_code: created.body.data.short_code, state: "ACTIVE", allow_download: false, shared_by: { display_name: "Admin", username: "admin" } });

    const publicView = await request(app).get(`/api/v1/public/documents/${created.body.data.short_code}`);
    expect(publicView.status).toBe(200);
    expect(publicView.headers["cache-control"]).toBe("no-store");
    expect(publicView.headers["x-robots-tag"]).toContain("noindex");
    expect(publicView.headers["referrer-policy"]).toBe("no-referrer");
    expect(publicView.body.data).toEqual({ document_code: "QT-01", category_name: null, title: "Quy trình công khai", description: "Bản chỉ đọc", file_type: "PDF", file_size: 999, version: "1.0", updated_at: ready.updated_at.toISOString(), ai_summary: "Tóm tắt an toàn cho người xem.", ai_summary_status: "READY", ai_summary_updated_at: ready.ai_summary_updated_at?.toISOString(), content: "Nội dung đã được phép công khai.", allow_download: false, allow_original_view: false, allow_audio: false, allow_audio_download: false, audio: null, relations: [], structured: null });
    expect(JSON.stringify(publicView.body)).not.toMatch(/secret-storage-key|secret-checksum|RESTRICTED|64d000000000000000000001/);
    expect((await request(app).get(`/api/v1/public/documents/${created.body.data.short_code}/download`)).status).toBe(403);
    expect(audits.entries.some((entry) => entry.action === "DOCUMENT_PUBLIC_SHARE_CREATED" && entry.actor_user_id === adminId)).toBe(true);
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(created.body.data.short_code);
  });

  it("does not disclose public-link management metadata to Users", async () => {
    const { app, ready, adminToken, userToken } = await fixture();
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
    const status = await request(app).get(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`);
    expect(status.status).toBe(403);
    expect(status.body).not.toHaveProperty("data");
    expect(JSON.stringify(status.body)).not.toContain(created.body.data.short_code);
    expect((await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: true })).status).toBe(403);
    expect((await request(app).delete(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${userToken}`)).status).toBe(403);
  });

  it("hides even legacy owned links from Users and lets Admin review the unapproved legacy list", async () => {
    const { app, ready, linked, shares, adminToken, userToken } = await fixture();
    shares.records.push(
      { id: "share-user", document_id: ready.id, token_hash: "user-hash", short_code: "user-short-code-12345678", active: true, allow_download: false, created_by: userId, created_at: new Date("2026-09-21T09:00:00.000Z") },
      { id: "share-admin", document_id: linked.id, token_hash: "admin-hash", short_code: "admin-short-code-12345678", active: true, allow_download: true, created_by: adminId, created_at: new Date("2026-09-21T10:00:00.000Z") },
    );

    const personal = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${userToken}`);
    expect(personal.status).toBe(403);
    expect(personal.body).not.toHaveProperty("data");
    expect(JSON.stringify(personal.body)).not.toContain("admin-short-code-12345678");

    const all = await request(app).get("/api/v1/document-shares").set("Authorization", `Bearer ${adminToken}`);
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.data.find((share: { id: string }) => share.id === "share-user")).toMatchObject({ state: "APPROVAL_REQUIRED", short_code: null, shared_by: { display_name: "User", username: "user" } });
    expect(all.body.data.find((share: { id: string }) => share.id === "share-admin")).toMatchObject({ shared_by: { display_name: "Admin", username: "admin" } });
  });

  it("validates tokens and hides missing or unreadable resources", async () => {
    const { app, linked, adminToken, userToken } = await fixture();
    expect((await request(app).get("/api/v1/public/documents/not-a-token")).status).toBe(400);
    expect((await request(app).get(`/api/v1/public/documents/${"a".repeat(43)}`)).status).toBe(404);
    expect((await request(app).get("/api/v1/documents/64d000000000000000000099/public-share").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/documents/${linked.id}/public-share`).set("Authorization", `Bearer ${userToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false })).status).toBe(403);
  });

  it("rejects non-READY and concurrent duplicate publication", async () => {
    const { app, ready, pending, adminToken } = await fixture();
    expect((await request(app).post(`/api/v1/documents/${pending.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z" })).status).toBe(409);
    const results = await Promise.all([
      request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false }),
      request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false }),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 201]);
  });

  it("revokes immediately and treats repeated revocation as idempotent", async () => {
    const { app, ready, adminToken, audits } = await fixture();
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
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
    const created = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: true, expires_at: expiresAt });
    expect(created.status).toBe(201);
    const code = created.body.data.short_code;
    expect((await request(app).get(`/api/v1/public/documents/${code}/download`)).status).toBe(200);

    const updated = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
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
    const sourceShare = await request(app).post(`/api/v1/documents/${ready.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
    const sourceCode = sourceShare.body.data.short_code;
    const privateView = await request(app).get(`/api/v1/public/documents/${sourceCode}`);
    expect(privateView.body.data.relations[0]).toEqual({ relation_type: "REFERENCES", title: "Tài liệu liên kết yêu cầu đăng nhập", requires_login: true, target_element_id: null });
    expect(JSON.stringify(privateView.body)).not.toMatch(/Tài liệu đích riêng tư|PRIVATE-02|Tóm tắt không được rò rỉ|sensitive note/);

    const targetShare = await request(app).post(`/api/v1/documents/${linked.id}/public-share`).set("Authorization", `Bearer ${adminToken}`).send({ approve_publication: true, expected_updated_at: "2026-09-21T08:00:00.000Z", allow_download: false });
    const publicView = await request(app).get(`/api/v1/public/documents/${sourceCode}`);
    expect(publicView.body.data.relations[0]).toMatchObject({ title: "Tài liệu đích riêng tư", document_code: "PRIVATE-02", summary: "Tóm tắt không được rò rỉ", file_type: "PDF", version: "1.0", updated_at: linked.updated_at.toISOString(), match_text: "sensitive note", short_code: targetShare.body.data.short_code, requires_login: false, target_element_id: "section-2" });
  });
});
