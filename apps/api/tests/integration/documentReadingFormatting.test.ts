import express from "express";
import request from "supertest";
import { createDocumentRouter } from "../../src/interfaces/http/documentRoutes";
import { errorHandler } from "../../src/common/middleware/errorHandler";
import { readingDocumentFixture } from "../helpers/readingDocumentFixture";

async function fixture() {
  const f = await readingDocumentFixture();
  const auth = { authenticate: async (token: string) => token === "denied" ? { ...f.actor, role: "USER" } : { ...f.actor }, requireAdmin: () => undefined };
  const processing = { getRawText: jest.fn(async () => "Nội dung đoạn văn.\nNgười hướng dẫn"), getStructuredDocument: jest.fn(async () => f.structured) };
  const app = express(); app.use(express.json()); app.use("/api/v1", createDocumentRouter(auth as never, f.service, 10000, processing as never)); app.use(errorHandler);
  return { ...f, processing, app };
}
test("text API projects original signature formatting and repeated reads preserve canonical text/revision", async () => {
  const f = await fixture(), path = `/api/v1/documents/${f.document.id}/text`, before = JSON.stringify(f.structured);
  const response = await request(f.app).get(path).set("authorization", "Bearer admin");
  expect(response.status).toBe(200);
  expect(response.body.data.structured.pages[0].elements[1].style.alignment).toBe("right");
  expect(response.body.data.text).toBe("Nội dung đoạn văn.\nNgười hướng dẫn");
  expect((await request(f.app).get(path).set("authorization", "Bearer admin")).body).toEqual(response.body);
  expect(JSON.stringify(f.structured)).toBe(before);
});
test("text API enforces auth, malformed IDs, missing resources and document ACL before reading originals", async () => {
  const f = await fixture(), path = `/api/v1/documents/${f.document.id}/text`;
  expect((await request(f.app).get(path)).status).toBe(401);
  expect((await request(f.app).get("/api/v1/documents/invalid/text").set("authorization", "Bearer admin")).status).toBe(400);
  expect((await request(f.app).get(path).set("authorization", "Bearer denied")).status).toBe(404);
  expect((await request(f.app).get("/api/v1/documents/64c000000000000000000099/text").set("authorization", "Bearer admin")).status).toBe(404);
  expect(f.storage.read).not.toHaveBeenCalled();
});
test("unavailable originals do not prevent reading stored content", async () => {
  const f = await fixture(); f.storage.read.mockRejectedValue(new Error("Private storage error"));
  const result = await request(f.app).get(`/api/v1/documents/${f.document.id}/text`).set("authorization", "Bearer admin");
  expect(result.status).toBe(200);
  expect(result.body.data.structured).toEqual(f.structured);
  expect(JSON.stringify(result.body)).not.toContain("Private storage error");
});
