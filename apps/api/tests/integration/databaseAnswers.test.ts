import request from "supertest";
import { DOCUMENT_SCOPE_NOTICE } from "../../src/domain/rag/documentQuestionScope";
import { ragFixture } from "../helpers/ragFixture";

async function fixture() {
  const f = await ragFixture(100, true, true);
  f.llm.complete.mockRejectedValue(new Error("Ollama unavailable"));
  return f;
}

function ask(f: Awaited<ReturnType<typeof fixture>>, question: string, extra = {}, role: "userAToken" | "userBToken" | "adminToken" = "userAToken") {
  return request(f.app).post("/api/v1/rag/query").set("authorization", `Bearer ${f[role]}`).send({ question, ...extra });
}

function expectDatabaseOnly(f: Awaited<ReturnType<typeof fixture>>) {
  expect(f.llm.complete).not.toHaveBeenCalled();
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
  expect(f.repository.candidateCalls).toEqual([]);
}

test.each([
  ["có bao nhiêu phòng ban trong đây", "2 phòng ban"],
  ["Có bao nhiêu danh mục trong đây?", "2 loại tài liệu"],
  ["Có mấy đơn vị trên hệ thống này?", "2 phòng ban"],
  ["Phòng ban trong đây có bao nhiêu?", "2 phòng ban"],
  ["Có bao nhiêu loại tài liệu trên website này?", "2 loại tài liệu"],
])("colloquial catalog counts never return a document list: %s", async (question, answer) => {
  const f = await fixture();
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [], documents: [] });
  expect(result.body.data).not.toHaveProperty("total_documents");
  expect(result.body.data.answer).toContain(answer);
  expect(result.body.data.answer).not.toMatch(/Tìm thấy .*tài liệu|Quy trình chung|Bí mật phòng B/u);
  expect(f.chats.records.at(-1)?.question).toBe(question);
  expectDatabaseOnly(f);
});

test.each([
  ["Cho tôi xem các phòng ban ở đây", "Hành chính (HC)"],
  ["Danh sách danh mục trong này", "Thông báo (TB)"],
  ["Danh mục ở đây gồm những gì?", "Quy trình (QT)"],
])("colloquial list requests return the requested master-data entity: %s", async (question, name) => {
  const f = await fixture();
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [], documents: [] });
  expect(result.body.data.answer).toContain(name);
  expectDatabaseOnly(f);
});

test("switching from document lists to catalog counts clears sources and keeps read retries safe", async () => {
  const f = await fixture();
  const first = await ask(f, "Liệt kê các tài liệu", {}, "adminToken");
  const session_id = first.body.data.session_id;
  const departments = await ask(f, "có bao nhiêu phòng ban trong đây", { session_id }, "adminToken");
  expect(departments.body.data.answer).toContain("2 phòng ban");
  expect(departments.body.data.documents).toEqual([]);
  const categories = await ask(f, "Có bao nhiêu danh mục trong đây?", { session_id }, "adminToken");
  expect(categories.body.data.answer).toContain("3 loại tài liệu");
  const repeated = await ask(f, "Có bao nhiêu danh mục trong đây?", { session_id }, "adminToken");
  expect(repeated.body.data.answer).toBe(categories.body.data.answer);
  expectDatabaseOnly(f);
});

test("colloquial catalog requests preserve status and inactive-catalog permissions", async () => {
  const f = await fixture();
  const question = "Liệt kê các danh mục ngừng hoạt động ở trong này";
  const denied = await ask(f, question);
  expect(denied.body.data.status).toBe("NO_CONTEXT");
  expect(JSON.stringify(denied.body)).not.toContain("Loại cũ");
  const allowed = await ask(f, question, {}, "adminToken");
  expect(allowed.body.data.answer).toContain("Loại cũ (OLD)");
  const active = await ask(f, "Có bao nhiêu phòng ban đang hoạt động trong đây?");
  expect(active.body.data.answer).toContain("2 phòng ban đang hoạt động");
  expectDatabaseOnly(f);
});

test.each(["Có bao nhiêu phòng ban ở miền Nam?", "Có bao nhiêu danh mục ở miền Nam?"])("rejects a wrong document-list plan for an unmatched catalog question: %s", async (question) => {
  const f = await fixture();
  f.llm.complete.mockResolvedValue(JSON.stringify({ action: "list_documents", question: "Liệt kê tài liệu", scope: "all", sources: [], category: null, department: null, uploader: null, file_type: null, shared: null }));
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "NO_CONTEXT", citations: [] });
  expect(result.body.data.documents ?? []).toEqual([]);
  expect(result.body.data.answer).not.toContain("Quy trình chung");
  expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
  expect(f.repository.candidateCalls).toEqual([]);
});

test("catalog requests still validate API input and fail safely without inventing database results", async () => {
  const f = await fixture();
  const question = "có bao nhiêu phòng ban trong đây";
  expect((await request(f.app).post("/api/v1/rag/query").send({ question })).status).toBe(401);
  expect((await ask(f, question, { filters: { category_id: "invalid" } })).status).toBe(400);
  const read = jest.spyOn(f.masterData, "listDepartments").mockResolvedValueOnce([]);
  expect((await ask(f, question)).body.data.answer).toContain("0 phòng ban");
  read.mockRejectedValueOnce(new Error("PRIVATE_DATABASE_ERROR"));
  const failed = await ask(f, question);
  expect(failed.status).toBe(503);
  expect(JSON.stringify(failed.body)).not.toContain("PRIVATE_DATABASE_ERROR");
  expectDatabaseOnly(f);
});

test.each(["cho tôi xem danh sách các tài khoản", "Cho mình xem tất cả tài khoản", "Liệt kê các người dùng trong hệ thống", "cho toi xem danh sach cac tai khoan"])("account listing reads users, not documents, when Ollama is offline: %s", async (question) => {
  const f = await fixture();
  const result = await ask(f, question, {}, "adminToken");
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [], documents: [] });
  expect(result.body.data).not.toHaveProperty("total_documents");
  expect(result.body.data.answer).toContain("Tìm thấy 3 tài khoản.");
  for (const name of ["usera", "userb", "admin"]) expect(result.body.data.answer).toContain(name);
  expect(result.body.data.answer).not.toContain("Quy trình chung");
  expect(result.body.data.answer).not.toContain("Bí mật phòng B");
  expect(result.body.data.answer).not.toMatch(/password_hash|token_version|UserPass123/u);
  expect(f.chats.records.at(-1)?.question).toBe(question);
  expect(f.chats.records.at(-1)?.answer).not.toContain("usera");
  expectDatabaseOnly(f);
});

test.each([
  ["Cho tôi xem danh sách tài khoản Admin", "Tìm thấy 1 tài khoản Admin.", true],
  ["Cho tôi xem các tài khoản người dùng thông thường", "Tìm thấy 2 tài khoản người dùng thông thường.", false],
  ["Xem giúp tôi danh sách tài khoản bị khóa", "Tìm thấy 0 tài khoản bị khóa.", false],
])("account list filters are executed, not dropped: %s", async (question, summary, hasAdmin) => {
  const f = await fixture();
  const result = await ask(f, question, {}, "adminToken");
  expect(result.status).toBe(200);
  expect(result.body.data.answer).toContain(summary);
  expect(result.body.data.answer.includes("| admin |")).toBe(hasAdmin);
  expectDatabaseOnly(f);
});

test("account listing replaces a previous document list in the same session", async () => {
  const f = await fixture();
  const first = await ask(f, "Liệt kê các tài liệu", {}, "adminToken");
  const next = await ask(f, "cho tôi xem danh sách các tài khoản", { session_id: first.body.data.session_id }, "adminToken");
  expect(next.body.data.answer).toContain("Tìm thấy 3 tài khoản.");
  expect(next.body.data.documents).toEqual([]);
  const repeated = await ask(f, "cho tôi xem danh sách các tài khoản", { session_id: first.body.data.session_id }, "adminToken");
  expect(repeated.body.data.answer).toBe(next.body.data.answer);
  expectDatabaseOnly(f);
});

test("account lists still require authentication, valid input and administrator access", async () => {
  const f = await fixture();
  const question = "cho tôi xem danh sách các tài khoản";
  expect((await request(f.app).post("/api/v1/rag/query").send({ question })).status).toBe(401);
  expect((await ask(f, question)).status).toBe(403);
  expect((await ask(f, question, { filters: { document_ids: ["invalid"] } }, "adminToken")).status).toBe(400);
  expectDatabaseOnly(f);
});

test.each([
  "cho tôi xem các  phòng ban", "Cho mình xem danh sách phòng ban nhé", "Bạn có thể cho tôi xem các phòng ban không?", "Có những phòng ban nào?", "Hệ thống gồm những phòng ban nào?", "Phòng ban gồm những gì?", "Xem giúp tôi các phòng ban trong hệ thống", "cho toi xem cac phong ban",
])("natural department-list requests return database names with Ollama offline: %s", async (question) => {
  const f = await fixture();
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [] });
  expect(result.body.data.answer).toContain("Hành chính (HC)");
  expect(result.body.data.answer).toContain("Phòng bí mật (BM)");
  expect(result.body.data.answer).toMatch(/2 phòng ban/u);
  expect(f.chats.records.at(-1)?.question).toBe(question);
  expectDatabaseOnly(f);
});

test.each([
  ["Đếm giúp tôi số phòng ban", "2 phòng ban"],
  ["Phòng ban đang hoạt động có bao nhiêu?", "2 phòng ban đang hoạt động"],
  ["Tổng cộng có bao nhiêu đơn vị?", "2 phòng ban"],
  ["Cho tôi xem các danh mục", "Quy trình (QT)"],
  ["Danh mục trong hệ thống gồm những gì?", "Thông báo (TB)"],
  ["Cho mình xem danh sách danh mục ngừng hoạt động", "Loại cũ (OLD)"],
])("natural catalog wording retains the operation and status: %s", async (question, answer) => {
  const f = await fixture();
  const result = await ask(f, question, {}, "adminToken");
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [] });
  expect(result.body.data.answer).toContain(answer);
  expectDatabaseOnly(f);
});

test("conversational wording does not bypass inactive-catalog permissions", async () => {
  const f = await fixture();
  const result = await ask(f, "Cho mình xem danh sách danh mục ngừng hoạt động");
  expect(result.body.data.status).toBe("NO_CONTEXT");
  expect(JSON.stringify(result.body)).not.toContain("Loại cũ");
  expectDatabaseOnly(f);
});

test.each([
  ["Cho tôi xem các tài liệu", 1],
  ["Tài liệu trong hệ thống có bao nhiêu?", 1],
  ["Xem giúp tôi danh sách tài liệu PDF", 1],
  ["Cho tôi xem tài liệu trong danh mục Quy trình", 1],
  ["Cho tôi xem tài liệu có tên KHONGTONTAI", 0],
])("natural document queries retain ACL and exact filters: %s", async (question, total) => {
  const f = await fixture();
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", total_documents: total, citations: [] });
  expect(JSON.stringify(result.body)).not.toContain("Bí mật phòng B");
  expectDatabaseOnly(f);
});

test("account count paraphrases still enforce admin access before model interpretation", async () => {
  const f = await fixture();
  const question = "Cho mình biết có tất cả bao nhiêu tài khoản?";
  expect((await ask(f, question)).status).toBe(403);
  const allowed = await ask(f, question, {}, "adminToken");
  expect(allowed.body.data.answer).toBe("Hệ thống có 3 tài khoản.");
  expectDatabaseOnly(f);
});

test("polite metadata and sharing queries retain document context and original history", async () => {
  const f = await fixture();
  const first = await ask(f, "Cho tôi biết tài liệu PUB.01 do ai đăng?");
  expect(first.body.data).toMatchObject({ status: "CATALOG", total_documents: 1 });
  expect(first.body.data.answer).toContain("User A");
  const question = "Xem giúp tôi tài liệu này có phiên bản nào?";
  const next = await ask(f, question, { session_id: first.body.data.session_id });
  expect(next.body.data).toMatchObject({ status: "CATALOG", total_documents: 1 });
  expect(f.chats.records.at(-1)?.question).toBe(question);
  const shared = await ask(f, "Cho tôi xem các tài liệu đang được chia sẻ ra bên ngoài", {}, "userBToken");
  expect(shared.body.data.total_documents).toBe(1);
  expect(shared.body.data.documents[0].document_id).toBe(f.repository.documents[1]!.id);
  expectDatabaseOnly(f);
});

test.each([
  ["Có bao nhiêu tài liệu trong hệ thống?", 1],
  ["Liệt kê tất cả các tài liệu trong hệ thống", 1],
  ["Có bao nhiêu tài liệu trong danh mục Quy trình?", 1],
  ["Liệt kê tài liệu trong danh mục Quy trình", 1],
  ["Liệt kê tài liệu PDF", 1],
  ["Liệt kê tài liệu có tên KHONGTONTAI", 0],
  ["Có bao nhiêu tài liệu trong danh mục KHONGTONTAI?", 0],
])("reads an ACL-filtered catalog with the planner enabled and Ollama offline: %s", async (question, total) => {
  const f = await fixture();
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", total_documents: total, citations: [] });
  expect(JSON.stringify(result.body)).not.toContain("Bí mật phòng B");
  expectDatabaseOnly(f);
});

test.each(["Ai đăng tài liệu này?", "Tài liệu này thuộc danh mục nào?", "Tài liệu này thuộc phòng ban nào?", "Tài liệu này có phiên bản nào?", "Tài liệu này có định dạng gì?", "Tài liệu PUB.01 do ai đăng?"])("reads document metadata without a model: %s", async (question) => {
  const f = await fixture();
  const result = await ask(f, question, { filters: { document_ids: [f.repository.documents[0]!.id] } });
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [], total_documents: 1 });
  expect(result.body.data.answer).not.toMatch(/Không tìm thấy|vui lòng/iu);
  expectDatabaseOnly(f);
});

test.each(["Có bao nhiêu danh mục?", "Liệt kê các phòng ban trong hệ thống", "Có bao nhiêu loại tài liệu đang hoạt động?"])("reads system catalogs directly: %s", async (question) => {
  const f = await fixture();
  const result = await ask(f, question);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [] });
  expect(result.body.data.answer).not.toContain("Loại cũ");
  expectDatabaseOnly(f);
});

test("account counts remain admin-only and never cite a document", async () => {
  const f = await fixture();
  const denied = await ask(f, "Có bao nhiêu tài khoản trong hệ thống?");
  expect(denied.status).toBe(403);
  const allowed = await ask(f, "Có bao nhiêu tài khoản trong hệ thống?", {}, "adminToken");
  expect(allowed.body.data).toMatchObject({ status: "CATALOG", answer: "Hệ thống có 3 tài khoản.", citations: [] });
  expectDatabaseOnly(f);
});

test("share counts and lists use active database links and sharing permissions", async () => {
  const f = await fixture();
  const question = "Có bao nhiêu tài liệu được chia sẻ ra bên ngoài?";
  const empty = await ask(f, question);
  expect(empty.body.data.total_documents).toBe(0);
  const count = await ask(f, question, {}, "adminToken");
  expect(count.body.data.total_documents).toBe(1);
  const list = await ask(f, "Liệt kê các tài liệu đang được chia sẻ ra bên ngoài", {}, "userBToken");
  expect(list.body.data.documents.map((item: { document_id: string }) => item.document_id)).toEqual([f.repository.documents[1]!.id]);
  f.shareRecords[0]!.expires_at = new Date(Date.now() - 1000);
  const expired = await ask(f, question, {}, "adminToken");
  expect(expired.body.data.total_documents).toBe(0);
  expectDatabaseOnly(f);
});

test("metadata and sharing follow-ups retain the same source without model rewriting", async () => {
  const f = await fixture();
  const first = await ask(f, "Tài liệu PUB.01 thuộc phòng ban nào?");
  expect(first.body.data.status).toBe("CATALOG");
  const session_id = first.body.data.session_id;
  const next = await ask(f, "Ai đăng tài liệu này?", { session_id });
  expect(next.body.data).toMatchObject({ status: "CATALOG", total_documents: 1 });
  expect(next.body.data.answer).toContain("User A");
  const shared = await ask(f, "Tài liệu đó đã chia sẻ ra bên ngoài chưa?", { session_id });
  expect(shared.body.data).toMatchObject({ status: "CATALOG", citations: [], answer: "Tài liệu này hiện không có liên kết chia sẻ ra bên ngoài còn hiệu lực." });
  expectDatabaseOnly(f);
});

test.each(["missing", "denied", "PROCESSING", "FAILED"])("unavailable metadata sources do not leak or call the model: %s", async (state) => {
  const f = await fixture();
  const selected = f.repository.documents[1]!;
  if (state === "PROCESSING" || state === "FAILED") selected.status = state;
  const id = state === "missing" ? "64c000000000000000000099" : selected.id;
  const result = await ask(f, "Ai đăng tài liệu này?", { filters: { document_ids: [id] } }, state === "denied" ? "userAToken" : "userBToken");
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject({ status: "CATALOG", citations: [], total_documents: 0 });
  expect(JSON.stringify(result.body)).not.toContain(selected.title);
  expectDatabaseOnly(f);
});

test("a metadata request cannot switch away from the open document", async () => {
  const f = await fixture();
  const result = await ask(f, "Tài liệu PB.02 do ai đăng?", { filters: { document_ids: [f.repository.documents[0]!.id] } }, "userBToken");
  expect(result.body.data.answer).toBe(DOCUMENT_SCOPE_NOTICE);
  expectDatabaseOnly(f);
});

test("a database failure is reported without asking the model to invent a result", async () => {
  const f = await fixture();
  jest.spyOn(f.repository, "findAuthorizedDocuments").mockRejectedValue(new Error("database offline"));
  expect((await ask(f, "Liệt kê các tài liệu")).status).toBe(503);
  expectDatabaseOnly(f);
});

test("data-only requests still validate authentication and API input", async () => {
  const f = await fixture();
  expect((await request(f.app).post("/api/v1/rag/query").send({ question: "Liệt kê các tài liệu" })).status).toBe(401);
  expect((await ask(f, "Liệt kê các tài liệu", { filters: { document_ids: ["invalid"] } })).status).toBe(400);
  expectDatabaseOnly(f);
});

test("retrying a read-only catalog is safe and reflects current database state", async () => {
  const f = await fixture();
  const first = await ask(f, "Liệt kê các tài liệu");
  const second = await ask(f, "Liệt kê các tài liệu", { session_id: first.body.data.session_id });
  expect(second.body.data.total_documents).toBe(first.body.data.total_documents);
  f.repository.documents[0]!.status = "PROCESSING";
  const third = await ask(f, "Liệt kê các tài liệu", { session_id: first.body.data.session_id });
  expect(third.body.data.total_documents).toBe(0);
  expectDatabaseOnly(f);
});
