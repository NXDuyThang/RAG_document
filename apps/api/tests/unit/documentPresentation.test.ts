import { documentFileTypePresentation, documentImageText, forceLeftAlignedStyle, isSpreadsheetDocumentType, usesLeftAlignedDocumentPresentation } from "../../../web/src/components/documentPresentation";

describe("document grid file type presentation", () => {
  it.each([
    ["PDF", "report.docx", { label: "PDF", iconClass: "pdf" }],
    ["DOC", "report.doc", { label: "DOC", iconClass: "doc" }],
    ["DOCX", "report.docx", { label: "DOCX", iconClass: "doc" }],
    ["XLS", "report.xls", { label: "XLS", iconClass: "xls" }],
    ["XLSX", "report.xlsx", { label: "XLSX", iconClass: "xls" }],
  ])("shows backend type %s exactly", (fileType, fileName, expected) => {
    expect(documentFileTypePresentation(fileType, fileName)).toEqual(expected);
  });

  it("falls back to the original file extension when type metadata is unavailable", () => {
    expect(documentFileTypePresentation(undefined, "Báo cáo.XLSX")).toEqual({ label: "XLSX", iconClass: "xls" });
    expect(documentFileTypePresentation("", "Quyết định.docx")).toEqual({ label: "DOCX", iconClass: "doc" });
  });

  it("uses a neutral file label for an unsupported type", () => {
    expect(documentFileTypePresentation("ZIP", "archive.zip")).toEqual({ label: "FILE", iconClass: "doc" });
  });
});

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

describe("spreadsheet document presentation", () => {
  it.each(["XLS", "XLSX", "xls", " xlsx "])("recognizes %s as a spreadsheet", (fileType) => {
    expect(isSpreadsheetDocumentType(fileType)).toBe(true);
  });

  it.each(["PDF", "DOCX", undefined])("does not recognize %s as a spreadsheet", (fileType) => {
    expect(isSpreadsheetDocumentType(fileType)).toBe(false);
  });
});


test('keeps embedded Word images free of legacy OCR text while retaining PDF scan text',()=>{
 expect(documentImageText({media_ref:'docx-fixture',text:'Legacy OCR hidden'})).toBe('');
 expect(documentImageText({media_ref:'pdf-page-1',text:'Chữ trong PDF scan'})).toBe('Chữ trong PDF scan');
 expect(documentImageText({media_ref:'pdf-page-2'})).toBe('');
});
