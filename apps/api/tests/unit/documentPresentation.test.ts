import { forceLeftAlignedStyle, usesLeftAlignedDocumentPresentation } from "../../../web/src/components/documentPresentation";

describe("structured document left-aligned presentation", () => {
  it.each(["PDF", "DOC", "DOCX"])("forces %s documents to the left", (fileType) => {
    expect(usesLeftAlignedDocumentPresentation(fileType)).toBe(true);
  });

  it.each(["XLS", "XLSX", undefined])("preserves source alignment for %s", (fileType) => {
    expect(usesLeftAlignedDocumentPresentation(fileType)).toBe(false);
  });

  it("overrides centered source text without discarding other typography", () => {
    expect(forceLeftAlignedStyle({ textAlign: "center", fontWeight: 700, lineHeight: 1.5 }, true)).toEqual({
      textAlign: "left",
      fontWeight: 700,
      lineHeight: 1.5,
    });
    expect(forceLeftAlignedStyle({ textAlign: "right" }, false)).toEqual({ textAlign: "right" });
  });
});
