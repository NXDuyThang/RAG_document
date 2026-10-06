import { linkedPublicDocumentHtml } from "../../../web/src/components/publicDocumentLinks";

const publicRelation = {
  relation_type: "REFERENCES" as const,
  title: "Quy trình tuyển dụng",
  document_code: "QT-02",
  summary: "Hướng dẫn các bước tuyển dụng nội bộ.",
  file_type: "PDF" as const,
  version: "2.1",
  updated_at: "2026-10-05T08:00:00.000Z",
  match_text: "quy trình liên quan",
  short_code: "public-short-code-123456",
  requires_login: false,
  target_element_id: "section-2",
};

test("renders safe linked-document metadata in the public hover card", () => {
  const html = linkedPublicDocumentHtml("Xem quy trình liên quan để thực hiện.", [publicRelation]);
  expect(html).toContain('href="/s/public-short-code-123456?focus=section-2"');
  expect(html).toContain("Tham chiếu");
  expect(html).toContain("Quy trình tuyển dụng");
  expect(html).toContain("Hướng dẫn các bước tuyển dụng nội bộ.");
  expect(html).toContain("Định dạng");
  expect(html).toContain("PDF");
  expect(html).toContain("Phiên bản");
  expect(html).toContain("2.1");
  expect(html).toContain("Cập nhật");
  expect(html).not.toContain("Mã tài liệu:");
  expect(html).not.toContain("Mở tài liệu được liên kết");
});

test("does not render metadata for a relation that requires login", () => {
  const html = linkedPublicDocumentHtml("Xem quy trình liên quan.", [{ ...publicRelation, requires_login: true }]);
  expect(html).toBe("Xem quy trình liên quan.");
  expect(html).not.toContain("QT-02");
});

test("escapes relation metadata before inserting the hover card", () => {
  const html = linkedPublicDocumentHtml("Xem quy trình liên quan.", [{ ...publicRelation, title: '<img src=x onerror="alert(1)">', summary: "<script>alert(1)</script>" }]);
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<img");
  expect(html).toContain("&lt;script&gt;");
  expect(html).toContain("&lt;img src=x onerror=");
});
