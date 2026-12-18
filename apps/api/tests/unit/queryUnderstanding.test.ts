import { understandQuery } from "../../src/domain/rag/queryUnderstanding";

test.each(["Ý 1 là gì?", "Bước 2 thực hiện thế nào?", "Điểm 3 giải thích sao?"])("recognizes answer-point digits without an ordinal marker: %s", (question) => {
  expect(understandQuery(question)).toMatchObject({ answerReference: true, reference: false, subjects: [] });
});

test("keeps account statistics, supported filters and account policy separate", () => {
  const count = understandQuery("Cho tôi biết hệ thống có tổng cộng bao nhiêu tài khoản Admin bị khóa?");
  expect(count).toMatchObject({ intent: "accounts", account: { supported: true, role: "ADMIN", status: "LOCKED" } });
  expect(understandQuery("Có bao nhiêu tài khoản tạo hôm qua?")).toMatchObject({ intent: "accounts", account: { supported: false } });
  expect(understandQuery("Theo quy định có bao nhiêu tài khoản được cấp?").intent).toBe("document_content");
  expect(understandQuery("Có bao nhiêu tài khoản?", { document_ids: ["selected"] }).intent).toBe("document_content");
});

test("distinguishes general file-format knowledge from scoped document metadata", () => {
  expect(understandQuery("PDF là gì?").intent).toBe("general");
  expect(understandQuery("PDF là gì?", { document_ids: ["selected"] }).intent).toBe("metadata");
  expect(understandQuery("Tài liệu PUB.01 có định dạng gì?").intent).toBe("metadata");
});

test("separates an answer point from document references and a new named source", () => {
  expect(understandQuery("Giải thích rõ ý thứ hai")).toMatchObject({ answerReference: true, reference: false, subjects: [] });
  expect(understandQuery("Tài liệu này có nội dung gì?").reference).toBe(true);
  expect(understandQuery("Tóm tắt tài liệu PB.02")).toMatchObject({ intent: "summary", subjects: ["pb.02"], summary: true });
});
import { parseMetadataQuestion, parseSystemCatalogQuestion } from "../../src/domain/rag/metadataQuestions";

test.each(["Nộp cho phòng ban nào?", "Gửi hồ sơ đến đơn vị nào?", "Trình phòng ban nào phê duyệt?"])("workflow recipients are not a system catalog: %s", question => {
  expect(parseSystemCatalogQuestion(question)).toBeNull();
  expect(parseMetadataQuestion(question)).toBeNull();
});
