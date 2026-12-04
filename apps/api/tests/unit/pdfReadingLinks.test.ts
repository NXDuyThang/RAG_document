import { pdfReadingMatches, pdfHighlightMatches, safePdfReadingLink } from "../../../web/src/components/pdfReadingLinks";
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
