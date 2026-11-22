import request from "supertest";
import { sign } from "jsonwebtoken";
import { createApp } from "../../src/app";
import type { ProcessingRepository, StructuredDocument } from "../../src/domain/processing/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const adminId = "64a000000000000000000001";
const userId = "64a000000000000000000002";
const documentId = "64b000000000000000000001";
const missingDocumentId = "64b000000000000000000099";

const initialDocument = (): StructuredDocument => ({
  documentId,
  type: "structured_document",
  parserVersion: "1.0.0",
  revision: 0,
  pages: [{
    pageNumber: 1,
    width: 800,
    height: 1000,
    elements: [{ id: "paragraph-1", type: "paragraph", order: 0, text: "Nội dung cũ" }],
  }],
});

class InMemoryProcessingRepository implements ProcessingRepository {
  document: StructuredDocument | null = initialDocument();
  reindexRequested = false;
  async ensureIndexes() { return undefined; }
  async claim() { return null; }
  async saveExtraction() { return undefined; }
  async saveNormalizedContent() { return undefined; }
  async replaceChunks() { return undefined; }
  async complete() { return false; }
  async fail() { return false; }
  async markStale() { return 0; }
  async listPendingIds() { return []; }
  async getRawText() { return "Nội dung cũ"; }
  async getStructuredDocument(requestedId: string) { return requestedId === documentId ? this.document : null; }
  async requestContentReindex(requestedId: string) { if (requestedId !== documentId || !this.document) return "NOT_FOUND" as const; if (this.reindexRequested) return "CONFLICT" as const; this.reindexRequested = true; return "REQUESTED" as const; }
  async requestOriginalReprocess(requestedId: string) { if (requestedId !== documentId || !this.document) return "NOT_FOUND" as const; if (this.reindexRequested) return "CONFLICT" as const; this.reindexRequested = true; return "REQUESTED" as const; }
  async updateStructuredDocument(requestedId: string, expectedRevision: number, document: StructuredDocument) {
    if (requestedId !== documentId || !this.document) return "NOT_FOUND" as const;
    if ((this.document.revision ?? 0) !== expectedRevision) return "CONFLICT" as const;
    this.document = { ...document, revision: expectedRevision + 1 };
    return "UPDATED" as const;
  }
}

function fixture() {
  const users = new InMemoryUsers([
    { id: adminId, username: "editoradmin", role: "ADMIN", status: "ACTIVE", token_version: 0 } as never,
    { id: userId, username: "editoruser", role: "USER", status: "ACTIVE", token_version: 0 } as never,
  ]);
  const processingRepository = new InMemoryProcessingRepository();
  const processingQueue = { enqueue: jest.fn(async () => undefined), registerHandler: jest.fn(), depth: () => 0 };
  const documents = {
    findById: async (id: string) => id === documentId ? { id, status: "READY", access_level: "PUBLIC" } : null,
    ensureIndexes: async () => undefined,
  } as never;
  const app = createApp({
    users,
    departments: new InMemoryDepartments([]),
    audits: new InMemoryAudits(),
    masterData: new InMemoryMasterData(),
    documents,
    storage: {} as never,
    processingRepository,
    processingQueue,
    jwtSecret: "secret",
  });
  const adminToken = sign({ sub: adminId, role: "ADMIN", type: "access", token_version: 0 }, "secret", { expiresIn: "1h" });
  const userToken = sign({ sub: userId, role: "USER", type: "access", token_version: 0 }, "secret", { expiresIn: "1h" });
  return { app, adminToken, userToken, processingRepository, processingQueue };
}

function validPayload(expectedRevision = 0) {
  return {
    expected_revision: expectedRevision,
    structured_document: {
      ...initialDocument(),
      revision: expectedRevision,
      pages: [{
        pageNumber: 1,
        width: 800,
        height: 1000,
        elements: [{
          id: "paragraph-1",
          type: "paragraph",
          order: 0,
          text: "Nội dung đã sửa",
          style: { bold: true, alignment: "justify", fontSize: 16, lineSpacing: 1.5, spaceBefore: 6, spaceAfter: 8, indentLeft: 12, firstLineIndent: 18 },
          runs: [{ text: "Nội dung ", bold: true }, { text: "đã sửa", italic: true }],
        }],
      }],
    },
  };
}

describe("Structured document editing", () => {
  it("allows Admin to update valid structured text and increments revision", async () => {
    const { app, adminToken, processingRepository, processingQueue } = fixture();
    const response = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(validPayload());
    expect(response.status).toBe(200);
    expect(response.body.data.revision).toBe(1);
    expect(processingRepository.document?.pages[0]?.elements[0]).toMatchObject({ text: "Nội dung đã sửa", style: { bold: true, lineSpacing: 1.5, firstLineIndent: 18 }, runs: [{ text: "Nội dung ", bold: true }, { text: "đã sửa", italic: true }] });
    expect(processingQueue.enqueue).toHaveBeenCalledWith({ documentId });
  });

  it("normalizes an edited table and accepts the canonical table schema on a round trip", async () => {
    const { app, adminToken } = fixture();
    const payload = validPayload() as Record<string, any>;
    payload.structured_document.pages[0].elements = [{
      id: "raw-table", type: "table", order: 0,
      rows: [["Stt", "Mã SV", "Họ tên", "Lớp"], ["1", "2224801030009 Nguyễn Vinh Quang", "", "D22KTPM01"]],
    }];
    const first = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(payload);
    expect(first.status).toBe(200);
    expect(first.body.data.pages[0].elements[0]).toMatchObject({ id: "table-1", headers: expect.arrayContaining([{ column: 0, text: "Stt" }]), normalization_status: "normalized" });
    expect(first.body.data.pages[0].elements[0].normalized_rows[0]).toMatchObject({ id: "table-1-r1", cells: expect.arrayContaining([{ column: 1, text: "2224801030009", rowspan: 1, colspan: 1 }, { column: 2, text: "Nguyễn Vinh Quang", rowspan: 1, colspan: 1 }]) });
    const repeated = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send({ expected_revision: 1, structured_document: first.body.data });
    expect(repeated.status).toBe(200);
  });

  it("rejects invalid structured content", async () => {
    const { app, adminToken } = fixture();
    const payload = validPayload();
    payload.structured_document.pages[0]!.elements[0]!.style.fontSize = 200;
    const response = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(payload);
    expect(response.status).toBe(400);
  });

  it("rejects text runs that do not reconstruct the element text", async () => {
    const { app, adminToken } = fixture();
    const payload = validPayload() as Record<string, any>;
    payload.structured_document.pages[0]!.elements[0]!.runs = [{ text: "Khác nội dung" }];
    const response = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(payload);
    expect(response.status).toBe(400);
  });

  it("requires authentication", async () => {
    const { app } = fixture();
    expect((await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).send(validPayload())).status).toBe(401);
  });

  it("forbids a regular User", async () => {
    const { app, userToken } = fixture();
    expect((await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${userToken}`).send(validPayload())).status).toBe(403);
  });

  it("returns not found for an unknown document", async () => {
    const { app, adminToken } = fixture();
    const payload = validPayload();
    payload.structured_document.documentId = missingDocumentId;
    expect((await request(app).patch(`/api/v1/documents/${missingDocumentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(payload)).status).toBe(404);
  });

  it("rejects a stale repeated save", async () => {
    const { app, adminToken } = fixture();
    const first = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(validPayload());
    const repeated = await request(app).patch(`/api/v1/documents/${documentId}/structured-document`).set("authorization", `Bearer ${adminToken}`).send(validPayload());
    expect(first.status).toBe(200);
    expect(repeated.status).toBe(409);
  });
});

describe("Content re-indexing", () => {
  it("queues a READY document for re-indexing from document_contents", async () => {
    const { app, adminToken, processingQueue } = fixture();
    const response = await request(app).post(`/api/v1/documents/${documentId}/process/reindex`).set("authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(202);
    expect(response.body.data).toEqual({ document_id: documentId, status: "PENDING", processing_source: "CONTENT" });
    expect(processingQueue.enqueue).toHaveBeenCalledWith({ documentId });
  });

  it("validates authentication, role, path and missing resources", async () => {
    const { app, adminToken, userToken } = fixture();
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reindex`)).status).toBe(401);
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reindex`).set("authorization", `Bearer ${userToken}`)).status).toBe(403);
    expect((await request(app).post("/api/v1/documents/not-an-id/process/reindex").set("authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).post(`/api/v1/documents/${missingDocumentId}/process/reindex`).set("authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });

  it("rejects a duplicate re-index request", async () => {
    const { app, adminToken, processingQueue } = fixture();
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reindex`).set("authorization", `Bearer ${adminToken}`)).status).toBe(202);
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reindex`).set("authorization", `Bearer ${adminToken}`)).status).toBe(409);
    expect(processingQueue.enqueue).toHaveBeenCalledTimes(1);
  });

  it("does not enqueue re-indexing when retained document content is missing", async () => {
    const { app, adminToken, processingRepository, processingQueue } = fixture();
    processingRepository.document = null;
    const response = await request(app).post(`/api/v1/documents/${documentId}/process/reindex`).set("authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(404);
    expect(processingQueue.enqueue).not.toHaveBeenCalled();
  });
});

describe("Original file re-extraction", () => {
  it("queues a READY document from its original file", async () => {
    const { app, adminToken, processingQueue } = fixture();
    const response = await request(app).post(`/api/v1/documents/${documentId}/process/reextract`).set("authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(202);
    expect(response.body.data).toEqual({ document_id: documentId, status: "PENDING", processing_source: "ORIGINAL" });
    expect(processingQueue.enqueue).toHaveBeenCalledWith({ documentId });
  });

  it("validates authentication, role, path, missing resources and duplicate requests", async () => {
    const { app, adminToken, userToken } = fixture();
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reextract`)).status).toBe(401);
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reextract`).set("authorization", `Bearer ${userToken}`)).status).toBe(403);
    expect((await request(app).post("/api/v1/documents/not-an-id/process/reextract").set("authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).post(`/api/v1/documents/${missingDocumentId}/process/reextract`).set("authorization", `Bearer ${adminToken}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reextract`).set("authorization", `Bearer ${adminToken}`)).status).toBe(202);
    expect((await request(app).post(`/api/v1/documents/${documentId}/process/reextract`).set("authorization", `Bearer ${adminToken}`)).status).toBe(409);
  });
});
