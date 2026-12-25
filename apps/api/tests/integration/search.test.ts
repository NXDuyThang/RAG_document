import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import { DocumentAccessService } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { SearchCandidate, SearchDocument, SearchInput, SearchRepository } from "../../src/domain/search/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const secret = "integration-search-secret-at-least-32-characters";
const departmentA = "64b000000000000000000001";
const departmentB = "64b000000000000000000002";
const category = "64d000000000000000000001";

type FixtureDocument = SearchDocument & { department_id: string; category_id: string; file_type: "PDF" | "DOCX"; access_level: "PUBLIC" | "DEPARTMENT" | "RESTRICTED"; allowed_department_ids: string[]; allowed_user_ids: string[]; status: "READY" | "PENDING" | "FAILED"; deleted_at?: Date };

class SearchFixtureRepository implements SearchRepository {
  readonly candidateDocumentIdCalls: string[][] = [];
  constructor(readonly documents: FixtureDocument[], readonly keyword: SearchCandidate[], readonly vector: SearchCandidate[]) {}
  async ensureIndexes() {}
  async findAuthorizedDocuments(user: UserRecord, filters: Pick<SearchInput, "department_id" | "category_id" | "file_type" | "file_types">): Promise<SearchDocument[]> {
    const access = new DocumentAccessService();
    return this.documents.filter((document) => access.canReadDocument(user, document) && document.status === "READY" && !document.deleted_at && (!filters.department_id || document.department_id === filters.department_id) && (!filters.category_id || document.category_id === filters.category_id) && (!filters.file_type || document.file_type === filters.file_type) && (!filters.file_types || filters.file_types.includes(document.file_type)));
  }
  async keywordCandidates(_query: string, documentIds: string[]): Promise<SearchCandidate[]> { this.candidateDocumentIdCalls.push(documentIds); return this.keyword.filter((candidate) => documentIds.includes(candidate.document_id)); }
  async vectorCandidates(_vector: readonly number[], documentIds: string[]): Promise<SearchCandidate[]> { this.candidateDocumentIdCalls.push(documentIds); return this.vector.filter((candidate) => documentIds.includes(candidate.document_id)); }
  async countIdentifierOccurrences() { return 0; }
}

async function fixture(searchLimit = 100) {
  const now = new Date();
  const users: UserRecord[] = [
    { id: "64a000000000000000000000", username: "admin", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "Admin", role: "ADMIN", department_id: departmentA, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000001", username: "usera", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User A", role: "USER", department_id: departmentA, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000002", username: "userb", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User B", role: "USER", department_id: departmentB, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const documents: FixtureDocument[] = [
    { id: "64c000000000000000000001", document_code: "PUB.01", title: "Quy trình công khai", department_id: departmentA, category_id: category, file_type: "PDF", access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
    { id: "64c000000000000000000002", title: "Nội bộ phòng A", department_id: departmentA, category_id: category, file_type: "DOCX", access_level: "DEPARTMENT", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
    { id: "64c000000000000000000003", title: "Bí mật phòng B", department_id: departmentB, category_id: category, file_type: "PDF", access_level: "DEPARTMENT", allowed_department_ids: [], allowed_user_ids: [], status: "READY" },
    { id: "64c000000000000000000004", title: "Chưa xử lý", department_id: departmentA, category_id: category, file_type: "PDF", access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "PENDING" },
    { id: "64c000000000000000000005", title: "Đã xóa", department_id: departmentA, category_id: category, file_type: "PDF", access_level: "PUBLIC", allowed_department_ids: [], allowed_user_ids: [], status: "READY", deleted_at: now },
  ];
  const allCandidates = documents.map((document, index) => ({ key: `chunk-${index}`, match_type: "CHUNK" as const, chunk_index: index, document_id: document.id, content: `Nội dung quy trình ${document.title}`, page_number: index + 1, source_location: `page:${index + 1}`, raw_score: 10 - index }));
  const repository = new SearchFixtureRepository(documents, allCandidates, [...allCandidates].reverse().map((item, index) => ({ ...item, raw_score: 0.9 - index * 0.1 })));
  const embeddings = { embedBatch: jest.fn(async () => [Array(10).fill(0.01) as number[]]) };
  const app = createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentA, departmentB]), audits: new InMemoryAudits(), masterData: new InMemoryMasterData(), searchRepository: repository, embeddingProvider: embeddings, searchLimit, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
  const login = async (username: "admin" | "usera" | "userb") => (await request(app).post("/api/v1/auth/login").send({ username, password: "UserPass123!" })).body.data.access_token as string;
  return { app, repository, embeddings, adminToken: await login("admin"), userAToken: await login("usera"), userBToken: await login("userb") };
}

test("search requires authentication", async () => {
  const { app } = await fixture();
  expect((await request(app).get("/api/v1/search?query=quy%20trình")).status).toBe(401);
});

test("finds whole and partial document codes before pagination within the authorized READY set", async () => {
  const { app, repository, embeddings, userAToken } = await fixture();
  const [visible, another, hidden, pending, deleted] = repository.documents;
  another!.document_code = "PUB.01/X";
  hidden!.document_code = "PUB.01/SECRET";
  pending!.document_code = "PUB.01/PENDING";
  deleted!.document_code = "PUB.01/DELETED";
  repository.keyword.splice(0, repository.keyword.length, {
    key: `metadata:${visible!.id}`, match_type: "METADATA", document_id: visible!.id, content: visible!.title, raw_score: 8,
  });
  const search = (query: string, params = {}) => request(app).get("/api/v1/search")
    .set("authorization", `Bearer ${userAToken}`).query({ query, mode: "KEYWORD", ...params });

  const first = await search("  pub.01  ", { limit: 1 }).expect(200);
  expect(first.body.meta).toMatchObject({ total: 2, total_documents: 2, total_occurrences: 0 });
  expect(first.body.data).toEqual([expect.objectContaining({ match_type: "METADATA", document_code: "PUB.01", chunk_id: null })]);
  await search("pub.01", { limit: 1, page: 2 }).expect(200).expect(({ body }) => {
    expect(body.data).toEqual([expect.objectContaining({ match_type: "METADATA", document_code: "PUB.01/X" })]);
  });
  repository.keyword.length = 0;
  await search("01/x", { file_type: "DOCX" }).expect(200).expect(({ body }) => {
    expect(body.data).toEqual([expect.objectContaining({ document_code: "PUB.01/X" })]);
  });
  for (const query of ["PUB.01/SECRET", "PUB.01/PENDING", "PUB.01/DELETED", "PUB.01/UNKNOWN", "PUB.*"]) {
    await search(query).expect(200).expect(({ body }) => {
      expect(body).toMatchObject({ data: [], meta: { total: 0, total_documents: 0 } });
    });
  }
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test("keyword search filters ACL and READY/deleted state before candidate retrieval", async () => {
  const { app, repository, embeddings, userAToken } = await fixture();
  const response = await request(app).get("/api/v1/search?query=quy%20trình&mode=KEYWORD").set("authorization", `Bearer ${userAToken}`);
  expect(response.status).toBe(200);
  expect(response.body.meta).toMatchObject({ total: 2, total_matches: 2, total_documents: 2 });
  expect(response.body.data.map((item: { document_id: string }) => item.document_id)).toEqual(["64c000000000000000000001", "64c000000000000000000002"]);
  expect(repository.candidateDocumentIdCalls[0]).toEqual(["64c000000000000000000001", "64c000000000000000000002"]);
  expect(JSON.stringify(response.body)).not.toContain("Bí mật phòng B");
  expect(JSON.stringify(response.body)).not.toContain("Chưa xử lý");
  expect(JSON.stringify(response.body)).not.toContain("Đã xóa");
  expect(embeddings.embedBatch).not.toHaveBeenCalled();
});

test("admin search sees every READY non-deleted document and no processing document", async () => {
  const { app, repository, adminToken } = await fixture();
  const response = await request(app).get("/api/v1/search?query=quy%20trình&mode=KEYWORD").set("authorization", `Bearer ${adminToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data.map((item: { document_id: string }) => item.document_id)).toEqual([
    "64c000000000000000000001",
    "64c000000000000000000002",
    "64c000000000000000000003",
  ]);
  expect(repository.candidateDocumentIdCalls[0]).toEqual([
    "64c000000000000000000001",
    "64c000000000000000000002",
    "64c000000000000000000003",
  ]);
  expect(JSON.stringify(response.body)).not.toContain("Chưa xử lý");
  expect(JSON.stringify(response.body)).not.toContain("Đã xóa");
});

test("request filters only narrow the authorized set", async () => {
  const { app, repository, userAToken } = await fixture();
  const response = await request(app).get(`/api/v1/search?query=quy%20trình&mode=KEYWORD&department_id=${departmentB}`).set("authorization", `Bearer ${userAToken}`);
  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ data: [], meta: { total: 0 } });
  expect(repository.candidateDocumentIdCalls).toHaveLength(0);
});

test("file type filter narrows results without widening access", async () => {
  const { app, userAToken } = await fixture();
  const response = await request(app).get("/api/v1/search?query=quy%20trình&mode=KEYWORD&file_type=DOCX").set("authorization", `Bearer ${userAToken}`);
  expect(response.body.data.map((item: { document_id: string }) => item.document_id)).toEqual(["64c000000000000000000002"]);
});

test("equivalent file type group uses OR within the group", async () => {
  const { app, userAToken } = await fixture();
  const response = await request(app).get("/api/v1/search?query=quy%20trình&mode=KEYWORD&file_types=PDF&file_types=DOCX").set("authorization", `Bearer ${userAToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data.map((item: { document_id: string }) => item.document_id)).toEqual([
    "64c000000000000000000001",
    "64c000000000000000000002",
  ]);
});

test.each(["SEMANTIC", "HYBRID"])("%s search returns safe contract fields", async (mode) => {
  const { app, userAToken } = await fixture();
  const response = await request(app).get(`/api/v1/search?query=quy%20trình&mode=${mode}`).set("authorization", `Bearer ${userAToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data[0]).toMatchObject({ match_type: "CHUNK", chunk_id: expect.any(String), chunk_index: expect.any(Number), document_id: expect.any(String), title: expect.any(String), version: null, page_number: expect.any(Number), source_location: expect.any(String), heading_path: expect.any(Array), element_ids: expect.any(Array), table_id: null, source_row_ids: expect.any(Array), occurrence_count: expect.any(Number), excerpt: expect.any(String), score: expect.any(Number) });
  expect(response.body.data[0]).toHaveProperty("document_code");
  expect(response.body.meta).toHaveProperty("total_occurrences");
  expect(response.body.data[0]).not.toHaveProperty("embedding");
  expect(response.body.data[0]).not.toHaveProperty("content");
});

test("different departments cannot infer hidden names, counts or excerpts", async () => {
  const { app, userBToken } = await fixture();
  const response = await request(app).get("/api/v1/search?query=quy%20trình&mode=KEYWORD").set("authorization", `Bearer ${userBToken}`);
  expect(response.body.meta.total).toBe(2);
  expect(response.body.data.map((item: { document_id: string }) => item.document_id)).toEqual(["64c000000000000000000001", "64c000000000000000000003"]);
  expect(JSON.stringify(response.body)).not.toContain("Nội bộ phòng A");
});

test.each(["query=", "query=x&mode=UNKNOWN", "query=x&page=0", "query=x&limit=101", "query=x&department_id=bad", "query=x&file_types=ZIP", "query=x&file_type=PDF&file_types=DOCX", "query=x&extra=true"])("rejects invalid query: %s", async (query) => {
  const { app, userAToken } = await fixture();
  expect((await request(app).get(`/api/v1/search?${query}`).set("authorization", `Bearer ${userAToken}`)).status).toBe(400);
});

test("rejects an overlong query", async () => {
  const { app, userAToken } = await fixture();
  expect((await request(app).get(`/api/v1/search?query=${"x".repeat(1001)}`).set("authorization", `Bearer ${userAToken}`)).status).toBe(400);
});

test("semantic dependency failure returns 503 while keyword remains available", async () => {
  const { app, embeddings, userAToken } = await fixture();
  embeddings.embedBatch.mockRejectedValue(new Error("offline"));
  expect((await request(app).get("/api/v1/search?query=x&mode=SEMANTIC").set("authorization", `Bearer ${userAToken}`)).status).toBe(503);
  expect((await request(app).get("/api/v1/search?query=x&mode=KEYWORD").set("authorization", `Bearer ${userAToken}`)).status).toBe(200);
});

test("repeated search requests are rate limited", async () => {
  const { app, userAToken } = await fixture(1);
  expect((await request(app).get("/api/v1/search?query=x&mode=KEYWORD").set("authorization", `Bearer ${userAToken}`)).status).toBe(200);
  expect((await request(app).get("/api/v1/search?query=x&mode=KEYWORD").set("authorization", `Bearer ${userAToken}`)).status).toBe(429);
});
