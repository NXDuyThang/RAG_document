import { explicitlyRequestsAnotherDocument, matchesSelectedDocumentReference } from "../../src/domain/rag/documentQuestionScope";

const document = { id: "doc", title: "Người lái đò sông Đà", document_code: "NLDSD" };

test.each(["Tóm lược tài liệu thành đoạn văn", "Tóm tắt tài liệu này bằng một đoạn văn", "Tóm lược văn bản đang mở dưới dạng đoạn văn"])("format instructions are not another document: %s", question => {
  expect(explicitlyRequestsAnotherDocument(question, document)).toBe(false);
});

test.each(["Tóm tắt tài liệu AI", "Tóm tắt tài liệu này và tài liệu AI", "So sánh văn bản này với văn bản ND367", "Tài liệu AI có nội dung gì?", "Tóm tắt tài liệu khác", "Tóm tắt tài liệu ‘AI’ cho tôi"])("detects an explicit source outside the selection without a catalog lookup: %s", (question) => {
  expect(explicitlyRequestsAnotherDocument(question, document)).toBe(true);
});

test.each(["Tóm tắt tài liệu này", "Nội dung chính là gì?", "Tóm tắt tài liệu NLDSD", "Tóm tắt tài liệu Người lái đò sông Đà", "Tài liệu NLDSD có nội dung gì?", "Tài liệu này có yêu cầu và thời hạn nào?", "Trong tài liệu này, AI được định nghĩa ra sao?", "Phân tích tài liệu này và tác động của nó", "Tóm tắt chương 2", "Tài liệu gồm những gì?", "Tài liệu PDF có gì?", "Giải thích ý thứ hai trong câu trả lời trước", "AI là gì?", "Tóm tắt AI"])("leaves current-source content or ambiguous topics to existing interpretation: %s", (question) => {
  expect(explicitlyRequestsAnotherDocument(question, document)).toBe(false);
});

test.each(["NLDSD", "Người lái đò sông Đà.pdf", "tài liệu Người lái đò sông Đà", "Người lái đò"])("matches a selected source label: %s", (reference) => {
  expect(matchesSelectedDocumentReference(reference, document)).toBe(true);
});

test.each(["AI", "ND367", "Báo cáo", "Người lái đò và AI"])("does not accept another source label: %s", (reference) => {
  expect(matchesSelectedDocumentReference(reference, document)).toBe(false);
});

test("does not mistake a detail question after the document noun for a source name", () => {
  expect(explicitlyRequestsAnotherDocument("Theo phần tóm tắt ở đầu tài liệu thì ai là người ký duyệt?", document)).toBe(false);
  expect(explicitlyRequestsAnotherDocument("Tài liệu NLDSD do ai đăng?", document)).toBe(false);
  expect(explicitlyRequestsAnotherDocument("Tài liệu AI do ai đăng?", document)).toBe(true);
});

test.each(["Có bao nhiêu tài liệu chia sẻ ra bên ngoài?", "Tài liệu đã được chia sẻ chưa?", "Tài liệu chưa được chia sẻ có bao nhiêu?"])("does not interpret sharing predicates as document names: %s", (question) => {
  expect(explicitlyRequestsAnotherDocument(question, document)).toBe(false);
});
