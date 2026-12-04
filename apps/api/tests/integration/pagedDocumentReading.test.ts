import express from "express";
import request from "supertest";
import { DocumentPreviewService } from "../../src/domain/documents/DocumentPreviewService";
import { createDocumentRouter } from "../../src/interfaces/http/documentRoutes";
import { errorHandler } from "../../src/common/middleware/errorHandler";
import { readingDocumentFixture } from "../helpers/readingDocumentFixture";

async function fixture() {
  const f = await readingDocumentFixture(); f.document.original_file_name = "source.docx";
  const converter = { convert: jest.fn(async () => Buffer.from("%PDF-1.7 source pages")) };
  const processing = { getStructuredDocument: jest.fn(async () => f.structured) };
  const auth = { authenticate: async (token: string) => token === "denied" ? { ...f.actor, role: "USER" } : { ...f.actor }, requireAdmin: () => undefined };
  const app = express(); app.use(express.json()); app.use("/api/v1", createDocumentRouter(auth as never, f.service, 10000, processing as never, undefined, new DocumentPreviewService(f.service, converter))); app.use(errorHandler);
  const get = (token = "admin", id = f.document.id) => request(app).get(`/api/v1/documents/${id}/preview?purpose=reading`).set("authorization", `Bearer ${token}`);
  return { ...f, app, get, converter, processing };
}
test("returns source PDF pages for the reading tab and reuses the rendition for retries", async () => {
  const f = await fixture(); const before = JSON.stringify(f.structured);
  for (let i = 0; i < 2; i += 1) { const result = await f.get(); expect(result.status).toBe(200); expect(result.headers["content-type"]).toContain("application/pdf"); expect(result.headers["cache-control"]).toBe("private, no-store"); expect(result.body).toEqual(Buffer.from("%PDF-1.7 source pages")); }
  expect(f.converter.convert).toHaveBeenCalledTimes(1); expect(JSON.stringify(f.structured)).toBe(before);
});
test("validates auth, ID, query and ACL before reading private source bytes", async () => {
  const f = await fixture();
  expect((await request(f.app).get(`/api/v1/documents/${f.document.id}/preview?purpose=reading`)).status).toBe(401);
  expect((await f.get("admin", "invalid")).status).toBe(400);
  expect((await f.get().query({ unexpected: "value" })).status).toBe(400);
  expect((await request(f.app).get(`/api/v1/documents/${f.document.id}/preview?purpose=unknown`).set("authorization", "Bearer admin")).status).toBe(400);
  expect((await f.get("denied")).status).toBe(404);
  expect((await f.get("admin", "64c000000000000000000099")).status).toBe(404);
  expect(f.storage.read).not.toHaveBeenCalled();
});
test("keeps edited canonical content and spreadsheets out of the paginated reading branch", async () => {
  const f = await fixture(); f.structured.revision = 1; expect((await f.get()).status).toBe(409);
  f.structured.revision = 0; f.document.file_type = "XLSX"; expect((await f.get()).status).toBe(415);
  f.document.file_type = "DOCX"; f.document.status = "PENDING"; expect((await f.get()).status).toBe(409);
  expect(f.storage.read).not.toHaveBeenCalled();
});
test("rechecks revision after a slow conversion and never returns stale source pages", async () => {
  const f = await fixture(); f.processing.getStructuredDocument.mockResolvedValueOnce({ ...f.structured, revision: 0 }).mockResolvedValueOnce({ ...f.structured, revision: 1 });
  const result = await f.get(); expect(result.status).toBe(409); expect(result.headers["content-type"]).toContain("application/json");
});
test("missing originals retain the safe dependency error for the extracted-content fallback", async () => {
  const f = await fixture(); f.storage.read.mockRejectedValue(new Error("private source path"));
  const result = await f.get(); expect(result.status).toBe(503); expect(JSON.stringify(result.body)).not.toContain("private source path");
});
