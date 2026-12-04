import bcrypt from "bcrypt";
import crypto from "crypto";
import fs from "fs/promises";
import request from "supertest";
import { createApp } from "../../src/app";
import type { DocumentRecord, DocumentRepository, DocumentFileReplacement } from "../../src/domain/documents/types";
import { fileVersionChanges } from "../../src/domain/documents/documentFileVersions";
import type { UserRecord } from "../../src/domain/auth/types";
import { ConflictError } from "../../src/common/errors/httpErrors";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "./inMemoryAuth";
import { InMemoryMasterData } from "./inMemoryMasterData";

export const versionDocumentId = "64c000000000000000000001";
const department = "64b000000000000000000001", category = "64d000000000000000000001";
export const oldVersionFile = Buffer.from("%PDF-1.7 old synthetic version");
export const newVersionFile = Buffer.from("%PDF-1.7 new synthetic version");
export class VersionDocuments implements DocumentRepository {
  records: DocumentRecord[] = [];
  failReplace = false;
  async ensureIndexes() {}
  async list() { return { documents: this.records, total: this.records.length }; }
  async findById(id: string) { return this.records.find((item) => item.id === id) ?? null; }
  async findByCode(code: string) { return this.records.find((item) => item.document_code === code) ?? null; }
  async create(record: Omit<DocumentRecord, "id">) { const created = { ...record, id: versionDocumentId }; this.records.push(created); return created; }
  async update(id: string, values: Partial<DocumentRecord>) { const record = await this.findById(id); if (!record) return null; Object.assign(record, values); return record; }
  async replaceFileVersion(previous: DocumentRecord, input: DocumentFileReplacement) {
    if (this.failReplace) throw new Error("PRIVATE_DATABASE_ERROR");
    const current = this.records.find((item) => item.id === previous.id);
    if (!current || current.deleted_at || !["READY", "FAILED"].includes(current.status) || current.updated_at.getTime() !== previous.updated_at.getTime() || current.checksum_sha256 !== previous.checksum_sha256 || (current.file_revision ?? 0) !== (previous.file_revision ?? 0)) return null;
    if (this.records.some((item) => item.id !== current.id && item.checksum_sha256 === input.checksum_sha256)) throw new ConflictError("Checksum already exists");
    const changes = fileVersionChanges(previous, input);
    Object.assign(current, changes.values);
    for (const key of Object.keys(changes.unset)) delete (current as unknown as Record<string, unknown>)[key];
    current.file_versions = [...(current.file_versions ?? []), changes.archive];
    return current;
  }
  async softDelete(id: string, actor: string) { return this.update(id, { deleted_at: new Date(), deleted_by: actor, cleanup_pending: true }); }
  async retryFailed(id: string) { return this.update(id, { status: "PENDING" }); }
  async cleanupResources(id: string) { this.records = this.records.filter((item) => item.id !== id); }
  async completeCleanup() {}
  async failCleanup(id: string, error: { code: string; message: string }) { await this.update(id, { cleanup_pending: true, cleanup_error: error }); }
}

export async function documentVersionFixture() {
  const now = new Date("2026-11-01T10:00:00.000Z");
  const admin: UserRecord = { id: "64a000000000000000000001", username: "version-admin", display_name: "Admin", password_hash: await bcrypt.hash("TestPass123!", 4), status: "ACTIVE", role: "ADMIN", token_version: 0, created_at: now, updated_at: now };
  const user = { ...admin, id: "64a000000000000000000002", username: "version-user", role: "USER" as const, department_id: department };
  const users = new InMemoryUsers([admin, user]);
  const documents = new VersionDocuments();
  const original: DocumentRecord = { id: versionDocumentId, title: "Synthetic version document", document_code: "DEMO01", description: "Keep metadata", original_file_name: "original.pdf", storage_key: "old-key", file_type: "PDF", mime_type: "application/pdf", file_size: oldVersionFile.length, checksum_sha256: crypto.createHash("sha256").update(oldVersionFile).digest("hex"), category_id: category, department_id: department, access_level: "RESTRICTED", allowed_user_ids: [user.id], allowed_department_ids: [], version: "1.0", status: "READY", processing_attempts: 3, chunk_count: 2, content_revision: 4, ai_summary: "OLD SUMMARY", ai_summary_status: "READY", ai_summary_model: "old-model", processing_resume: true, processing_checkpoint_attempt: 3, created_by: admin.id, created_at: now, updated_at: now };
  documents.records.push(original);
  const files = new Map<string, Buffer>([["old-key", oldVersionFile]]);
  const deleted: string[] = [];
  const storage = { save: jest.fn(async (input: { content?: Buffer; temporaryPath?: string }) => { const content = input.content ?? await fs.readFile(input.temporaryPath!); const key = `file-${files.size}-${crypto.randomUUID()}`; files.set(key, content); return key; }), read: jest.fn(async (key: string) => { const content = files.get(key); if (!content) throw new Error("MISSING_FILE"); return content; }), delete: jest.fn(async (key: string) => { deleted.push(key); files.delete(key); }) };
  const audits = new InMemoryAudits();
  const queue = { depth: () => 0, registerHandler: jest.fn(), enqueue: jest.fn(async (_input: { documentId: string }) => undefined) };
  const masterData = new InMemoryMasterData([{ id: department, name: "Demo", code: "DEMO", status: "ACTIVE", created_at: now, updated_at: now }], [{ id: category, name: "Demo", code: "DEMO", status: "ACTIVE", created_at: now, updated_at: now }]);
  const app = createApp({ users, departments: new InMemoryDepartments([department]), audits, masterData, documents, storage, processingQueue: queue, jwtSecret: "version-test-secret-at-least-32-characters", bcryptRounds: 4 });
  const login = async (username: string) => (await request(app).post("/api/v1/auth/login").send({ username, password: "TestPass123!" })).body.data.access_token as string;
  const adminToken = await login(admin.username), userToken = await login(user.username);
  const upload = (options: { token?: string; id?: string; version?: string; expected?: string; content?: Buffer; name?: string; mime?: string } = {}) => request(app).post(`/api/v1/documents/${options.id ?? versionDocumentId}/versions`)
    .set("authorization", `Bearer ${options.token ?? adminToken}`).field("version", options.version ?? "2.0")
    .field("expected_updated_at", options.expected ?? now.toISOString()).attach("file", options.content ?? newVersionFile, { filename: options.name ?? "replacement.pdf", contentType: options.mime ?? "application/pdf" });
  return { app, original, documents, storage, files, deleted, queue, audits, users, admin, user, adminToken, userToken, upload };
}
