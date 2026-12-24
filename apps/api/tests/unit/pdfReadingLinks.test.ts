import { citationTextRange, documentReadingLinks, linkedReadingHtml, pdfReadingMatches, pdfHighlightMatches, safePdfReadingLink } from "../../../web/src/components/pdfReadingLinks";
const target = { href: "/documents/64c000000000000000000001", label: "Quy trình", matchText: "Quy trình 01" };
test("matches confirmed links across PDF spans, whitespace and line breaks with source offsets", () => {
  const text = "Xem QUY\nTRÌNH 01 để biết chi tiết. Quy trình 01.";
  const matches = pdfReadingMatches(text, [target]);
  expect(matches.map(m => text.slice(m.start, m.end))).toEqual(["QUY\nTRÌNH 01", "Quy trình 01"]);
  expect(matches.every(m => m.link.href === target.href)).toBe(true);
});
test("longer link wins overlapping phrases; unknown text never creates a link", () => {
  const matches = pdfReadingMatches("Quy trình 01", [{ ...target, matchText: "Quy trình" }, target]);
  expect(matches).toHaveLength(1); expect(matches[0]?.link.matchText).toBe("Quy trình 01");
  expect(pdfReadingMatches("Unrelated source", [target])).toEqual([]);
});
test.each(["javascript:alert(1)", "data:text/html,bad", "//evil.example", "/admin/users", target.href + "?focus=paragraph"])("rejects untrusted or paragraph destination %s", href => {
  expect(safePdfReadingLink({ ...target, href })).toBe(false);
  expect(pdfReadingMatches("Quy trình 01", [{ ...target, href }])).toEqual([]);
});
test("permits confirmed external HTTP destinations and matching marks without inventing links", () => {
  expect(pdfReadingMatches("Quy trình 01", [{ ...target, href: "https://example.com/file", external: true }])).toHaveLength(1);
  const text = "Một câu trên\nhai dòng";
  expect(pdfHighlightMatches(text, ["trên hai", ""]).map(m => text.slice(m.start, m.end))).toEqual(["trên\nhai"]);
  expect(pdfReadingMatches("Text", [{ ...target, matchText: " " }])).toEqual([]);
});

test("relation notes, incoming relations and inaccessible targets never create inline links", () => {
  const source = "6b24496c37fab064707ffb7b", id = "6b24496937fab064707ffb6f";
  const heading = "Checklist cấp và thu hồi tài khoản nhân viên";
  const relation = { source_document_id: source, target_document_id: id, note: heading };
  const targetDocument = { id, title: "Bảng theo dõi chi phí chiến dịch", document_code: "LH-25" };
  const links = documentReadingLinks([{ relation, targetDocument }], source, "/documents");
  expect(linkedReadingHtml(heading, links, value => value)).toBe(heading);
  expect(pdfReadingMatches("Xem LH–25. Không khớp LH-250.", links)).toHaveLength(1);
  expect(documentReadingLinks([{ relation, targetDocument, targetAccessDenied: true }], source, "/documents")).toEqual([]);
  expect(documentReadingLinks([{ relation: { source_document_id: id }, targetDocument }], source, "/documents")).toEqual([]);
  expect(documentReadingLinks([{ relation, targetDocument: { ...targetDocument, id: source } }], source, "/documents")).toEqual([]);
  expect(documentReadingLinks([{ relation, targetDocument: null }], source, "/documents")).toEqual([]);
});

test("highlights one contiguous passage across spans and ignores ambiguous repeats", () => {
  const source = "Ngày hiệu lực. Chữ ở logo. Các bước\n xử lý hồ sơ đầy đủ.";
  const result = citationTextRange(source, "Các bước xử lý hồ sơ đầy đủ");
  expect(result && source.slice(result.start, result.end)).toBe("Các bước\n xử lý hồ sơ đầy đủ");
  expect(citationTextRange(source + source, "Các bước xử lý hồ sơ đầy đủ")).toBeUndefined();
  expect(citationTextRange(source, "Ngày xử lý")).toBeUndefined();
});
