import { parseCategoryCatalogQuestion, parseMetadataQuestion, matchesMetadata } from "../../src/domain/rag/metadataQuestions";

test.each([
  "Hệ thống có bao nhiêu loại tài liệu?",
  "Có tổng cộng bao nhiêu loại tài liệu?",
  "Số lượng loại tài liệu là bao nhiêu?",
  "Có bao nhiêu loại tài liệu đang hoạt động?",
])("counts system categories: %s", (question) => expect(parseCategoryCatalogQuestion(question)).toBe("count"));

test.each([
  "Tài liệu PUB.01 là loại tài liệu nào?",
  "Loại tài liệu của PUB.01 là gì?",
  "Có bao nhiêu bước trong quy trình của tài liệu PUB.01?",
  "Liệt kê các điều kiện trong tài liệu PUB.01",
])("never routes a document detail/content request to the category catalogue: %s", (question) => expect(parseCategoryCatalogQuestion(question)).toBeNull());

test.each([
  ["PUB.01 do ai đăng lên?", "pub.01", "uploader"],
  ["Tài liệu PUB.01 được ai tải lên?", "pub.01", "uploader"],
  ["Ai là người đăng tài liệu PUB.01?", "pub.01", "uploader"],
  ["Loại tài liệu của PUB.01 là gì?", "pub.01", "category"],
  ["Tài liệu PUB.01 thuộc phòng nào?", "pub.01", "department"],
  ["Tài liệu \"Quy định nhân sự\" thuộc phòng ban nào?", "quy dinh nhan su", "department"],
])("identifies the requested document and field: %s", (question, subject, field) => {
  expect(parseMetadataQuestion(question)).toMatchObject({ subject, fields: expect.arrayContaining([field]), criteria: {} });
});

test.each([
  ["Danh sách tài liệu thuộc loại \"Quy trình\"", "category", "quy trinh"],
  ["Phòng ban Hành chính có bao nhiêu tài liệu?", "department", "hanh chinh"],
  ["Có bao nhiêu tài liệu do User A đăng lên?", "uploader", "user a"],
])("separates filter values from document titles: %s", (question, field, value) => {
  expect(parseMetadataQuestion(question)).toMatchObject({ subject: "", criteria: { [field]: value } });
});

test("a document code never matches the prefix of another code", () => {
  const intent = parseMetadataQuestion("Tài liệu PUB.01 thuộc loại nào?")!;
  expect(matchesMetadata({ document: { id: "1", title: "Một tài liệu khác", document_code: "PUB.010" }, search: {} }, intent)).toBe(false);
});
