import { databaseQuestion } from "../../src/domain/rag/databaseQuestions";
import { normalizeMetadata } from "../../src/domain/rag/metadataQuestions";
import { parseCatalogQuestion, understandQuery } from "../../src/domain/rag/queryUnderstanding";

const selected = { document_ids: ["64c000000000000000000001"] };

test.each(["Các bản trong danh mục Quy trình, đưa danh sách giúp mình", "Liệt kê các bản thuộc danh mục Quy trình"])("a category filter on documents is not a request for the category catalog: %s", (question) => {
  expect(understandQuery(question).intent).not.toBe("system_catalog");
});

test.each([
  ["có bao nhiêu phòng ban trong đây", "department", "count"],
  ["Có bao nhiêu danh mục trong đây?", "category", "count"],
  ["Cho tôi xem các phòng ban ở đây", "department", "list"],
  ["Danh sách danh mục trong này", "category", "list"],
  ["Có mấy đơn vị trên hệ thống này?", "department", "count"],
  ["Có bao nhiêu loại tài liệu trên website này?", "category", "count"],
  ["Cho tôi xem danh mục trong ứng dụng này", "category", "list"],
  ["co bao nhieu phong ban o trong day", "department", "count"],
  ["Có bao nhiêu phòng ban đang hoạt động trong đây?", "department", "count"],
  ["Liệt kê các danh mục ngừng hoạt động ở trong này", "category", "list"],
  ["Phòng ban trong đây có bao nhiêu?", "department", "count"],
  ["Danh mục ở đây gồm những gì?", "category", "list"],
])("resolves an explicit catalog entity with a colloquial system location: %s", (question, entity, kind) => {
  expect(databaseQuestion({ question })).toMatchObject({ interpretationRoute: "database_lookup", understood: { intent: "system_catalog", system: { entity, kind } } });
});

test.each(["Có bao nhiêu phòng ban trong tài liệu PUB.01?", "Danh mục trong tài liệu này là gì?", "Liệt kê các phòng ban ở miền Nam", "Cho tôi xem danh mục trong đây rồi tóm tắt tài liệu", "Có bao nhiêu danh mục trên website khác?"])("does not reinterpret source references or unknown location filters as the system catalog: %s", (question) => {
  expect(databaseQuestion({ question })?.understood?.intent).not.toBe("system_catalog");
});

test.each(["cho tôi xem danh sách các tài khoản", "Cho mình xem tất cả tài khoản", "Liệt kê các người dùng trong hệ thống", "Danh sách tài khoản đang hoạt động", "Xem giúp tôi danh sách tài khoản bị khóa", "Cho tôi xem các tài khoản Admin", "cho toi xem danh sach cac tai khoan"])("routes account lists to the account executor, never documents: %s", (question) => {
  expect(databaseQuestion({ question })).toMatchObject({ interpretationRoute: "database_lookup", understood: { intent: "accounts", account: { kind: "list", supported: true } } });
});

test.each([
  "cho tôi xem các  phòng ban", "Cho mình xem danh sách phòng ban nhé", "Bạn có thể cho tôi xem các phòng ban không?", "Vui lòng hiển thị các phòng ban", "Xem giúp tôi các phòng ban trong hệ thống", "Cho tôi xin danh sách tất cả các phòng ban", "Tôi muốn xem toàn bộ phòng ban", "Liệt kê giúp tôi các đơn vị", "Có những phòng ban nào?", "Hệ thống gồm những phòng ban nào?", "Hệ thống hiện có các phòng ban nào?", "Phòng ban gồm những gì?", "Danh sách phòng ban hiện có", "Phòng ban nào đang hoạt động?", "Các đơn vị trong hệ thống", "cho toi xem cac phong ban", "Cho tôi biết các phòng ban trong hệ thống", "Đếm giúp tôi số phòng ban", "Phòng ban có bao nhiêu?", "Hiện có bao nhiêu phòng ban?", "Có tất cả bao nhiêu phòng ban?", "Tổng cộng có bao nhiêu đơn vị?", "Phòng ban đang hoạt động có bao nhiêu?", "Cho tôi xem các danh mục", "Tôi muốn biết có những loại tài liệu nào", "Danh mục trong hệ thống gồm những gì?", "Cho mình xem danh sách danh mục ngừng hoạt động",
])("understands natural system-catalog wording without inference: %s", (question) => {
  expect(databaseQuestion({ question })).toMatchObject({ interpretationRoute: "database_lookup", understood: { intent: "system_catalog" } });
});

test.each([
  ["Cho tôi xem các tài liệu", "document_catalog"],
  ["Tôi muốn xem toàn bộ các tài liệu trong hệ thống", "document_catalog"],
  ["Xem giúp tôi danh sách tài liệu PDF", "metadata"],
  ["Cho tôi xem tài liệu trong danh mục biểu mẫu", "metadata"],
  ["Tài liệu trong hệ thống có bao nhiêu?", "document_catalog"],
  ["Cho mình biết có tất cả bao nhiêu tài khoản?", "accounts"],
  ["Đếm giúp tôi số tài khoản đang hoạt động", "accounts"],
  ["Tài khoản bị khóa có bao nhiêu?", "accounts"],
  ["Cho tôi xem các tài liệu đang được chia sẻ ra bên ngoài", "shared_documents"],
  ["Cho tôi biết tài liệu PUB.01 do ai đăng?", "metadata"],
  ["Xem giúp tôi tài liệu này có phiên bản nào?", "metadata"],
])("shares request wording across database executors: %s", (question, intent) => {
  expect(databaseQuestion({ question })).toMatchObject({ interpretationRoute: "database_lookup", understood: { intent } });
});

test.each([
  "Cho tôi xem các phòng ban ở miền Nam", "Cho tôi xem các phòng ban thành lập năm nay", "Cho tôi xem các phòng ban và giải thích chức năng", "Có những phòng ban nào theo tài liệu PUB.01?", "Phòng ban có bao nhiêu tài liệu?", "Cho tôi xem các tài khoản cùng mật khẩu", "Cho tôi xem các tài liệu rồi tóm tắt", "Cho tôi xem các tài liệu PDF và DOCX", "Cho tôi biết tài liệu PUB.01 có bao nhiêu phòng ban?",
])("does not lose scope or unsupported conditions in conversational wording: %s", (question) => {
  expect(databaseQuestion({ question })).toBeUndefined();
});

test("preserves named filters and the requested operation", () => {
  expect(databaseQuestion({ question: 'Cho tôi xem tài liệu có tên "AI nhé"' })?.understood?.catalog?.subject).toBe('"ai nhe"');
  expect(databaseQuestion({ question: "Cho tôi xem các phòng ban" })?.understood?.system?.kind).toBe("list");
  expect(databaseQuestion({ question: "Phòng ban đang hoạt động có bao nhiêu?" })?.understood?.system).toEqual({ entity: "department", kind: "count", status: "ACTIVE" });
  expect(databaseQuestion({ question: "Cho mình xem danh sách danh mục ngừng hoạt động" })?.understood?.system).toEqual({ entity: "category", kind: "list", status: "INACTIVE" });
  expect(parseCatalogQuestion("liet ke tai lieu Drive AI")?.subject).toBe("");
  expect(parseCatalogQuestion("liet ke tai lieu co ten Drive AI")?.subject).toBe("Drive AI");
});

test.each(["Cho tôi danh sách phòng ban", "Đưa cho tôi danh sách các phòng ban", "Xin danh sách phòng ban", "Lấy danh sách các đơn vị"])("accepts requests for a list without an explicit show verb: %s", (question) => {
  expect(databaseQuestion({ question })?.understood?.system).toEqual({ entity: "department", kind: "list" });
});

test.each([
  ["Có bao nhiêu tài liệu trong hệ thống?", "document_catalog"],
  ["Liệt kê tất cả các tài liệu trong hệ thống", "document_catalog"],
  ["Liệt kê các tài liệu", "document_catalog"],
  ["Liệt kê tài liệu có tên AI", "document_catalog"],
  ["Có bao nhiêu tài liệu trong danh mục biểu mẫu?", "category_documents"],
  ["Liệt kê tài liệu trong danh mục biểu mẫu", "metadata"],
  ["Liệt kê tài liệu PDF", "metadata"],
  ["Có bao nhiêu tài khoản trong hệ thống?", "accounts"],
  ["Có bao nhiêu tài khoản đang hoạt động?", "accounts"],
  ["Có bao nhiêu tài liệu được chia sẻ ra bên ngoài?", "shared_documents"],
  ["Liệt kê các tài liệu đang được chia sẻ ra bên ngoài", "shared_documents"],
  ["Có bao nhiêu loại tài liệu trong hệ thống?", "system_catalog"],
  ["Có bao nhiêu danh mục?", "system_catalog"],
  ["Liệt kê các phòng ban trong hệ thống", "system_catalog"],
  ["Tài liệu PUB.01 do ai đăng?", "metadata"],
  ["Tài liệu PUB.01 thuộc phòng ban nào?", "metadata"],
  ["Tài liệu PUB.01 có phiên bản nào?", "metadata"],
])("routes a clear data-only request without model interpretation: %s", (question, intent) => {
  expect(databaseQuestion({ question })).toMatchObject({ interpretationRoute: "database_lookup", understood: { intent } });
});

test.each(["Ai đăng tài liệu này?", "Tài liệu này thuộc danh mục nào?", "Tài liệu này có định dạng gì?", "Tài liệu này đã chia sẻ ra bên ngoài chưa?"])("supports an explicitly selected source: %s", (question) => {
  expect(databaseQuestion({ question, filters: selected })).toMatchObject({ interpretationRoute: "database_lookup", filters: selected });
});

test.each([
  "Tóm tắt tài liệu này", "Tài liệu này có yêu cầu hoặc thời hạn nào?", "So sánh tài liệu AI và báo cáo", "Giải thích vì sao tài liệu này thay đổi phiên bản", "Có bao nhiêu tài liệu trong tháng này?", "Liệt kê tài liệu PDF và DOCX", "Liệt kê tài liệu mới nhất", "Có bao nhiêu tài khoản là nữ?", "Có bao nhiêu phòng ban ở miền Nam?", "Liệt kê tài liệu rồi tóm tắt từng tài liệu", "Cho biết phiên bản và đánh giá độ tin cậy của tài liệu này", "Theo tài liệu có bao nhiêu tài khoản?",
])("does not silently drop conditions or replace content reasoning: %s", (question) => {
  expect(databaseQuestion({ question, filters: /tai lieu nay/u.test(normalizeMetadata(question)) ? selected : undefined })).toBeUndefined();
});

test("does not ignore an unknown qualifier after a file format", () => {
  expect(databaseQuestion({ question: "Liệt kê tài liệu PDF ở miền Nam" })).toBeUndefined();
});

test.each(["ý của tôi là tài liệu người lái đò sông đà và tài liệu AI", "Các bản trong danh mục Quy trình, đưa danh sách giúp mình"])("leaves corrections and unanchored paraphrases with the conversation interpreter: %s", (question) => {
  expect(databaseQuestion({ question })).toBeUndefined();
});

test("retains the exact category condition instead of listing the whole catalog", () => {
  expect(databaseQuestion({ question: "Liệt kê tài liệu trong danh mục biểu mẫu" })?.understood?.metadata?.criteria.category).toBe("bieu mau");
});
