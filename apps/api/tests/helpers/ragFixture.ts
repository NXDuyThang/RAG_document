import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import type { LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";
import type { PublicDocumentShareRecord, PublicDocumentShareRepository } from "../../src/domain/publicShares/types";
import { DocumentAccessService } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { ChatRecordInput, ChatRepository } from "../../src/domain/rag/types";
import type { AuthorizedDocumentFilters, SearchCandidate, SearchDocument, SearchRepository } from "../../src/domain/search/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const secret = "integration-rag-secret-at-least-32-characters";
const departmentA = "64b000000000000000000001";
const departmentB = "64b000000000000000000002";
const category = "64d000000000000000000001";
type FixtureDocument = SearchDocument & { department_id: string; category_id: string; access_level: "PUBLIC" | "DEPARTMENT" | "RESTRICTED"; allowed_department_ids: string[]; allowed_user_ids: string[]; status: "READY" | "PENDING" | "PROCESSING" | "FAILED"; deleted_at?: Date };

class Chats implements ChatRepository {
  records: ChatRecordInput[] = [];
  async ensureIndexes() {}
  async create(input: ChatRecordInput) { this.records.push(input); return { id: `64f00000000000000000000${this.records.length}` }; }
  async findLatestBySession(userId: string, sessionId: string) { return [...this.records].reverse().find((record) => record.user_id === userId && record.session_id === sessionId && record.status !== "CONVERSATION") ?? null; }
  async findLatestTurnBySession(userId: string, sessionId: string) { return [...this.records].reverse().find((record) => record.user_id === userId && record.session_id === sessionId) ?? null; }
  async findById(id: string) { return this.records.find((_record, index) => id === `64f00000000000000000000${index + 1}`) ?? null; }
  async findRecentBySession(userId: string, sessionId: string, limit: number) { return [...this.records].reverse().filter((record) => record.user_id === userId && record.session_id === sessionId && ["COMPLETED", "CATALOG", "CONVERSATION"].includes(record.status)).slice(0, limit); }
}

class RagRepository implements SearchRepository {
  candidateCalls: string[][] = [];
  constructor(readonly documents: FixtureDocument[], readonly chunks: SearchCandidate[]) {}
  async ensureIndexes() {}
  async findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> {
    const access = new DocumentAccessService();
    return this.documents.filter((document) => document.status === "READY" && access.canReadDocument(user, document) && (!filters.department_id || document.department_id === filters.department_id) && (!filters.category_id || document.category_id === filters.category_id) && (!filters.document_ids || filters.document_ids.includes(document.id)));
  }
  async keywordCandidates(_query: string, ids: string[]) { this.candidateCalls.push(ids); return this.chunks.filter((chunk) => ids.includes(chunk.document_id)); }
  async vectorCandidates(_vector: readonly number[], ids: string[]) { this.candidateCalls.push(ids); return this.chunks.filter((chunk) => ids.includes(chunk.document_id)); }
  async readDocumentChunks(id: string, offset: number, limit: number) { return this.chunks.filter((chunk) => chunk.document_id === id).slice(offset, offset + limit); }
  async countIdentifierOccurrences() { return 0; }
}

export async function ragFixture(ragLimit = 100, withShares = false, plannerEnabled = false, planner?: import("../../src/infrastructure/openai/createPlannerProvider").PlannerProviderSelection, generation?: import("../../src/infrastructure/openai/createGenerationProvider").GenerationProviderSelection) {
  const now = new Date();
  const users: UserRecord[] = [
    { id: "64a000000000000000000001", username: "usera", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User A", role: "USER", department_id: departmentA, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000002", username: "userb", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User B", role: "USER", department_id: departmentB, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000003", username: "admin", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const documents: FixtureDocument[] = [
    { id: "64c000000000000000000001", document_code: "PUB.01", title: "Quy trình chung", version: "1", department_id: departmentA, category_id: category, access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
    { id: "64c000000000000000000002", document_code: "PB.02", title: "Bí mật phòng B", version: "1", department_id: departmentB, category_id: category, access_level: "DEPARTMENT", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
  ];
  const chunks: SearchCandidate[] = [
    { key: "64e000000000000000000001", match_type: "CHUNK", chunk_index: 0, document_id: documents[0]!.id, content: "Nhân viên nộp hồ sơ trong năm ngày làm việc.", page_number: 1, raw_score: 0.9 },
    { key: "64e000000000000000000002", match_type: "CHUNK", chunk_index: 0, document_id: documents[1]!.id, content: "Nội dung tuyệt mật của phòng B.", page_number: 4, raw_score: 0.95 },
  ];
  documents[0]!.created_by = users[0]!.id;
  documents[0]!.file_type = "PDF";
  documents[1]!.created_by = users[1]!.id;
  const masterData = new InMemoryMasterData([
    { id: departmentA, name: "Hành chính", code: "HC", status: "ACTIVE", created_at: now, updated_at: now },
    { id: departmentB, name: "Phòng bí mật", code: "BM", status: "ACTIVE", created_at: now, updated_at: now },
  ], [
    { id: category, name: "Quy trình", code: "QT", status: "ACTIVE", created_at: now, updated_at: now },
    { id: "64d000000000000000000002", name: "Thông báo", code: "TB", status: "ACTIVE", created_at: now, updated_at: now },
    { id: "64d000000000000000000003", name: "Loại cũ", code: "OLD", status: "INACTIVE", created_at: now, updated_at: now },
  ]);
  const repository = new RagRepository(documents, chunks);
  const chats = new Chats();
  const embeddings = { embedBatch: jest.fn(async () => [Array(10).fill(0.01) as number[]]) };
  const llm = { complete: jest.fn(async (_request: LlmRequest) => JSON.stringify({ status: "COMPLETED", answer: "Thời hạn là năm ngày làm việc.", citation_keys: ["C1"] })) };
  const shareRecords: PublicDocumentShareRecord[] = [{ id: "share-b", document_id: documents[1]!.id, token_hash: "fake-test-hash", active: true, allow_download: false, created_by: users[1]!.id, created_at: now }];
  const shares: PublicDocumentShareRepository = {
    ensureIndexes: async () => undefined,
    findActiveByDocumentId: async (id) => shareRecords.find((share) => share.document_id === id && share.active) ?? null,
    findActiveByDocumentIds: async (ids) => shareRecords.filter((share) => ids.includes(share.document_id) && share.active),
    findActiveByTokenHash: async () => null, findByCodeOrTokenHash: async () => null, listRecent: async () => [],
    createActive: async () => null, updateActive: async () => null, revokeActive: async () => false,
  };
  const app = createApp({ planner, generation, users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentA, departmentB]), audits: new InMemoryAudits(), masterData, searchRepository: repository, embeddingProvider: embeddings, chatRepository: chats, ragLlmProvider: generation?.llm ?? llm, ragLimit, ...(withShares ? { publicDocumentShares: shares } : {}), jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 }, plannerEnabled);
  const login = async (username: "usera" | "userb" | "admin") => (await request(app).post("/api/v1/auth/login").send({ username, password: "UserPass123!" })).body.data.access_token as string;
  return { app, repository, chats, embeddings, llm, masterData, userAToken: await login("usera"), userBToken: await login("userb"), adminToken: await login("admin"), shareRecords };
}
