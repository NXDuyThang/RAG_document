import express from "express";
import request from "supertest";
import { createDocumentRouter } from "../../src/interfaces/http/documentRoutes";
import { errorHandler } from "../../src/common/middleware/errorHandler";
import { SourceDocumentReadingService } from "../../src/domain/documents/SourceDocumentReadingService";
import { readingDocumentFixture } from "../helpers/readingDocumentFixture";
import { sourceWordFixture } from "../helpers/sourceWordFixture";

async function fixture() {
  const f = await readingDocumentFixture(); f.storage.read.mockResolvedValue(await sourceWordFixture());
  const auth = { authenticate: async (token: string) => token === "denied" ? { ...f.actor, role: "USER" } : { ...f.actor }, requireAdmin: () => undefined };
  const converter = { convert: jest.fn(async () => sourceWordFixture()) };
  const reading = new SourceDocumentReadingService(f.service, converter, 1_000_000);
  const processing = { getStructuredDocument: jest.fn(async () => f.structured) };
  const app = express(); app.use(express.json()); app.use("/api/v1", createDocumentRouter(auth as never, f.service, 10000, processing as never, undefined, undefined, reading)); app.use(errorHandler);
  const get = (token = "admin", id = f.document.id) => request(app).get(`/api/v1/documents/${id}/reading`).set("authorization", `Bearer ${token}`);
  return { ...f, converter, reading, processing, app, get };
}
test("source reading preserves database content, deduplicates retries and returns private HTML to an authorized user", async () => {
  const f = await fixture(), before = JSON.stringify(f.structured);
  const results = await Promise.all([f.get(), f.get()]);
  for (const result of results) { expect(result.status).toBe(200); expect(result.body.data).toEqual({ format: "source-word-html", html: "<p>Nội dung tài liệu</p>" }); expect(result.headers["cache-control"]).toBe("private, no-store"); }
  expect(f.storage.read).toHaveBeenCalledTimes(1); expect(f.converter.convert).not.toHaveBeenCalled(); expect(JSON.stringify(f.structured)).toBe(before);
  f.actor.status = "LOCKED";
  expect((await f.get()).status).toBe(404);
});
test("validates authentication, IDs, missing resources and ACL before reading any original", async () => {
  const f = await fixture();
  expect((await request(f.app).get(`/api/v1/documents/${f.document.id}/reading`)).status).toBe(401);
  expect((await f.get("admin", "invalid")).status).toBe(400);
  expect((await f.get().query({ path: "untrusted" })).status).toBe(400);
  expect((await f.get("admin", "64c000000000000000000099")).status).toBe(404);
  expect((await f.get("denied")).status).toBe(404);
  expect(f.storage.read).not.toHaveBeenCalled();
});
test("does not override edited content or process unsupported/not-ready documents", async () => {
  const f = await fixture(); f.structured.revision = 1; expect((await f.get()).status).toBe(409);
  f.structured.revision = 0; f.document.file_type = "PDF"; expect((await f.get()).status).toBe(415);
  f.document.file_type = "DOCX"; f.document.status = "PROCESSING"; expect((await f.get()).status).toBe(409);
  expect(f.storage.read).not.toHaveBeenCalled();
});
test("missing/corrupt originals return a safe fallback error and failed reads can be retried", async () => {
  const f = await fixture(); f.storage.read.mockRejectedValueOnce(new Error("secret storage path"));
  const failed = await f.get(); expect(failed.status).toBe(503); expect(JSON.stringify(failed.body)).not.toContain("secret storage path");
  expect((await f.get()).status).toBe(200);
  const broken = await fixture(); broken.storage.read.mockResolvedValue(Buffer.from("invalid")); expect((await broken.get()).status).toBe(503);
});
test("DOC uses local conversion and access is rechecked after conversion", async () => {
  const f = await fixture(); f.document.file_type = "DOC";
  expect((await f.get()).status).toBe(200); expect(f.converter.convert).toHaveBeenCalledTimes(1);
  const revoked = await fixture(); revoked.document.file_type = "DOC";
  revoked.converter.convert.mockImplementation(async () => { revoked.actor.token_version += 1; return sourceWordFixture(); });
  expect((await revoked.get()).status).toBe(403);
});
test("does not return the original layout when canonical content changes while rendering", async () => {
  const f = await fixture();
  f.processing.getStructuredDocument.mockResolvedValueOnce({ ...f.structured, revision: 0 }).mockResolvedValueOnce({ ...f.structured, revision: 1 });
  const result = await f.get(); expect(result.status).toBe(409); expect(result.body.data).toBeUndefined();
});
test("cached HTML still respects a changed document allowlist", async () => {
  const f = await fixture();
  f.actor.role = "USER"; f.document.allowed_user_ids = [f.actor.id];
  expect((await f.get()).status).toBe(200);
  f.document.allowed_user_ids = [];
  expect((await f.get()).status).toBe(404);
});
