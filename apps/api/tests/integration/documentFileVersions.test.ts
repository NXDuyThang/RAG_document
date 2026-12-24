import request from "supertest";
import { documentVersionFixture, versionDocumentId, oldVersionFile } from "../helpers/documentVersionFixture";

test.each([["TXT", "replacement.txt", "text/plain"], ["MD", "replacement.md", "text/markdown"]])("accepts a UTF-8 %s replacement and preserves the archived PDF", async (type, name, mime) => {
  const f = await documentVersionFixture();
  const response = await f.upload({ name, mime, content: Buffer.from("# Synthetic document\n\nNew content", "utf8") });
  expect(response.status).toBe(202);
  expect(f.original.file_type).toBe(type);
  expect(f.original.mime_type).toBe(`${mime}; charset=utf-8`);
  expect(f.original.file_versions?.[0]?.file_type).toBe("PDF");
  expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
});

test("legacy unnamed first files are v1 and cannot be replaced by another version named v1", async () => {
  const f = await documentVersionFixture(); f.original.version = undefined;
  const versions = await request(f.app).get(`/api/v1/documents/${versionDocumentId}/versions`).set("authorization", `Bearer ${f.adminToken}`);
  expect(versions.body.data[0].version).toBe("v1");
  expect((await f.upload({ version: "v1" })).status).toBe(409);
  expect((await f.upload({ version: "v2" })).status).toBe(202);
  expect(f.original.file_versions?.[0]?.version).toBe("v1");
});

test("updates the same document, archives the original and queues a fresh extraction", async () => {
  const f = await documentVersionFixture(); const response = await f.upload();
  expect(response.status).toBe(202);
  expect(response.body.data).toMatchObject({ id: versionDocumentId, version: "2.0", status: "PENDING", title: "Synthetic version document", document_code: "DEMO01", description: "Keep metadata", access_level: "RESTRICTED", allowed_user_ids: [f.user.id], processing_attempts: 3, chunk_count: 0, ai_summary: null });
  expect(f.original).toMatchObject({ file_revision: 1, content_revision: 0, processing_source: "ORIGINAL" });
  expect(f.original.processing_resume).toBeUndefined(); expect(f.original.processing_checkpoint_attempt).toBeUndefined();
  expect(f.original.ai_summary).toBeUndefined();
  expect(f.original.file_versions).toHaveLength(1);
  expect(f.files.get("old-key")).toEqual(oldVersionFile);
  expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
  const history = await request(f.app).get(`/api/v1/documents/${versionDocumentId}/versions`).set("authorization", `Bearer ${f.adminToken}`);
  expect(history.body.data.map((item: { version: string }) => item.version)).toEqual(["2.0", "1.0"]);
  expect(history.body.data[0]).toMatchObject({ is_current: true, revision: 1 });
  expect(JSON.stringify(history.body)).not.toMatch(/storage_key|old-key|file_versions/u);
  const old = await request(f.app).get(`/api/v1/documents/${versionDocumentId}/versions/0/download`).set("authorization", `Bearer ${f.adminToken}`);
  expect(old.status).toBe(200); expect(old.body).toEqual(oldVersionFile);
});
test("a repeated or stale upload cannot create a duplicate version", async () => {
  const f = await documentVersionFixture();
  expect((await f.upload()).status).toBe(202);
  expect((await f.upload()).status).toBe(409);
  expect(f.original.file_versions).toHaveLength(1); expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
});
test("concurrent requests commit exactly one version and discard only the losing new file", async () => {
  const f = await documentVersionFixture();
  const results = await Promise.all([f.upload(), f.upload()]);
  expect(results.map((result) => result.status).sort()).toEqual([202, 409]);
  expect(f.original.file_versions).toHaveLength(1); expect(f.files.size).toBe(2);
  expect(f.files.has("old-key")).toBe(true); expect(f.queue.enqueue).toHaveBeenCalledTimes(1);
});
test.each(["PENDING", "PROCESSING"] as const)("rejects replacing a document while %s", async (status) => {
  const f = await documentVersionFixture(); f.original.status = status;
  expect((await f.upload()).status).toBe(409); expect(f.storage.save).not.toHaveBeenCalled();
});
test("allows replacing a failed original without resuming old canonical content", async () => {
  const f = await documentVersionFixture(); f.original.status = "FAILED";
  expect((await f.upload()).status).toBe(202); expect(f.original.processing_resume).toBeUndefined();
});
test.each([{ content: oldVersionFile }, { version: "1.0" }, { expected: "2026-10-01T00:00:00.000Z" }])("rejects duplicate bytes/label or stale snapshot %j", async (input) => {
  const f = await documentVersionFixture(); expect((await f.upload(input)).status).toBe(409); expect(f.storage.save).not.toHaveBeenCalled();
});
test.each([{ content: Buffer.alloc(0) }, { version: " " }, { expected: "invalid" }, { version: "x".repeat(51) }])("validates malformed upload %j", async (input) => {
  const f = await documentVersionFixture(); expect((await f.upload(input)).status).toBe(400); expect(f.storage.save).not.toHaveBeenCalled();
});
test.each([{ content: Buffer.from("bad content") }, { name: "replacement.docx" }, { content: Buffer.from("%PDF-1.7 /Encrypt") }])("rejects invalid type/content %j", async (input) => {
  const f = await documentVersionFixture(); expect((await f.upload(input)).status).toBe(415); expect(f.storage.save).not.toHaveBeenCalled();
});
test("enforces existing upload size limit", async () => {
  const f = await documentVersionFixture(); expect((await f.upload({ content: Buffer.alloc(1001) })).status).toBe(413); expect(f.storage.save).not.toHaveBeenCalled();
});
test("requires authentication for history, and Admin for upload and archived downloads", async () => {
  const f = await documentVersionFixture();
  expect((await request(f.app).post(`/api/v1/documents/${versionDocumentId}/versions`)).status).toBe(401);
  expect((await f.upload({ token: f.userToken })).status).toBe(403);
  for (const path of ["versions", "versions/0/download"]) {
    expect((await request(f.app).get(`/api/v1/documents/${versionDocumentId}/${path}`)).status).toBe(401);
    expect((await request(f.app).get(`/api/v1/documents/${versionDocumentId}/${path}`).set("authorization", `Bearer ${f.userToken}`)).status).toBe(path === "versions" ? 200 : 403);
  }
  expect(f.storage.save).not.toHaveBeenCalled();
});
test("missing and malformed identifiers never upload files", async () => {
  const f = await documentVersionFixture();
  expect((await f.upload({ id: "64c000000000000000000099" })).status).toBe(404);
  expect((await f.upload({ id: "bad" })).status).toBe(400);
  expect((await request(f.app).get(`/api/v1/documents/${versionDocumentId}/versions/99/download`).set("authorization", `Bearer ${f.adminToken}`)).status).toBe(404);
  expect((await request(f.app).get(`/api/v1/documents/${versionDocumentId}/versions/-1/download`).set("authorization", `Bearer ${f.adminToken}`)).status).toBe(400);
  expect(f.storage.save).not.toHaveBeenCalled();
});
test("database failure deletes the new orphan and leaves the current file intact", async () => {
  const f = await documentVersionFixture(); f.documents.failReplace = true;
  expect((await f.upload()).status).toBeGreaterThanOrEqual(500);
  expect(f.files.size).toBe(1); expect(f.files.has("old-key")).toBe(true); expect(f.original.version).toBe("1.0");
});
test("queue failure leaves a committed PENDING file for durable recovery", async () => {
  const f = await documentVersionFixture(); f.queue.enqueue.mockRejectedValue(new Error("offline"));
  expect((await f.upload()).status).toBe(202); expect(f.files.size).toBe(2); expect(f.original.status).toBe("PENDING");
});
test("audit failure cannot delete an already committed current file", async () => {
  const f = await documentVersionFixture(); jest.spyOn(f.audits, "write").mockRejectedValue(new Error("audit offline"));
  expect((await f.upload()).status).toBeGreaterThanOrEqual(500);
  expect(f.files.has(f.original.storage_key)).toBe(true); expect(f.original.file_versions).toHaveLength(1);
});
test("revoked admin permission during storage IO discards the new file", async () => {
  const f = await documentVersionFixture(); const save = f.storage.save.getMockImplementation()!;
  f.storage.save.mockImplementation(async (input) => { const key = await save(input); f.admin.role = "USER"; return key; });
  expect((await f.upload()).status).toBe(403); expect(f.files.size).toBe(1); expect(f.original.version).toBe("1.0");
});
test("soft delete removes archived and current file resources", async () => {
  const f = await documentVersionFixture(); await f.upload();
  expect((await request(f.app).delete(`/api/v1/documents/${versionDocumentId}`).set("authorization", `Bearer ${f.adminToken}`)).status).toBe(204);
  expect(f.files.size).toBe(0);
});
test("failed archived-file cleanup retains the tombstone and file keys for retry", async () => {
  const f = await documentVersionFixture(); await f.upload();
  const originalDelete = f.storage.delete.getMockImplementation()!;
  f.storage.delete.mockImplementation(async (key) => { if (key === "old-key") throw new Error("offline"); await originalDelete(key); });
  expect((await request(f.app).delete(`/api/v1/documents/${versionDocumentId}`).set("authorization", `Bearer ${f.adminToken}`)).status).toBe(204);
  const tombstone = await f.documents.findById(versionDocumentId);
  expect(tombstone).toMatchObject({ cleanup_pending: true, cleanup_error: { code: "CLEANUP_FAILED" } });
  expect(tombstone?.file_versions?.[0]?.storage_key).toBe("old-key");
  expect(f.files.has("old-key")).toBe(true);
});

test("diff enforces the current ACL and each archived revision ACL", async () => {
  const f = await documentVersionFixture();
  f.original.allowed_user_ids = [];
  expect((await f.upload({ name: "new.txt", mime: "text/plain", content: Buffer.from("New fixture line") })).status).toBe(202);
  f.original.status = "READY";
  f.original.access_level = "PUBLIC";
  const versions = "/api/v1/documents/" + versionDocumentId + "/versions";
  const history = await request(f.app).get(versions).set("authorization", "Bearer " + f.userToken);
  expect(history.body.data.map((file: { revision: number }) => file.revision)).toEqual([1]);
  const path = versions + "/compare?from=0&to=1";
  const read = jest.spyOn(f.storage, "read");
  expect((await request(f.app).get(path).set("authorization", "Bearer " + f.userToken)).status).toBe(404);
  expect(read).not.toHaveBeenCalled();
  f.original.file_versions![0]!.archived_access!.allowed_user_ids = [f.user.id];
  expect((await request(f.app).get(path).set("authorization", "Bearer " + f.userToken)).status).toBe(200);
  f.original.access_level = "RESTRICTED";
  expect((await request(f.app).get(path).set("authorization", "Bearer " + f.userToken)).status).toBe(404);
});
