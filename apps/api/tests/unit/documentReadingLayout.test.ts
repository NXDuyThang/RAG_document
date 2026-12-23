import type { StructuredPageDto } from "@document-rag/contracts";
import { documentReaderBlockStyle, buildReadingElements, isLamHaiReadingDocument, lamHaiReadingEmphasis } from "../../../web/src/components/documentReadingLayout";

test("scopes the Lam Hai presentation to the 26 document codes", () => {
  const codes = Array.from({ length: 26 }, (_, index) => `LH-${String(index + 1).padStart(2, "0")}`);
  expect(codes.every(isLamHaiReadingDocument)).toBe(true);
  expect(isLamHaiReadingDocument(" lh-26 ")).toBe(true);
  for (const code of [null, undefined, "LH-00", "LH-27", "LH-1", "LH-01-A", "QT-01"]) {
    expect(isLamHaiReadingDocument(code)).toBe(false);
  }
});

test("adds emphasis to existing headings and explicit labels without modifying source text", () => {
  expect(lamHaiReadingEmphasis({ type: "heading", heading_level: 1 })).toBe("title");
  expect(lamHaiReadingEmphasis({ type: "heading", heading_level: 3 })).toBe("section");
  expect(lamHaiReadingEmphasis({ type: "paragraph", text: "Mục 01 – Lập đơn và bàn giao" })).toBe("section");
  const note = { type: "paragraph", text: "Ghi chú: Dùng biểu mẫu hiện hành.", style: { italic: false } } as const;
  expect(lamHaiReadingEmphasis(note)).toBe("note");
  expect(note).toMatchObject({ text: "Ghi chú: Dùng biểu mẫu hiện hành.", style: { italic: false } });
  expect(lamHaiReadingEmphasis({ type: "paragraph", text: "1. Gửi đơn trước hai ngày." })).toBeUndefined();
  expect(lamHaiReadingEmphasis({ type: "table", text: "Ghi chú: Nội dung ô" })).toBeUndefined();
});

test("keeps separate canonical tables and all normalized rows even when headers match", () => {
  const pages: StructuredPageDto[] = [{ pageNumber: 1, width: 100, height: 100, elements: [
    { id: "a", type: "table", order: 0, rows: [["Name"], ["First"]], source_element_ids: ["raw-a"] },
    { id: "b", type: "table", order: 1, rows: [["Name"], ["Second"]] },
  ] }];
  const result = buildReadingElements(pages);
  expect(result).toHaveLength(2);
  expect(result[1]?.rows).toEqual([["Name"], ["Second"]]);
  expect(result[0]?.__sourceElementIds).toEqual(["a", "raw-a"]);
});

test("keeps source pages and every heading, paragraph and table in canonical order", () => {
  const pages: StructuredPageDto[] = [
    { pageNumber: 1, width: 100, height: 200, elements: [{ id: "intro", type: "paragraph", order: 0, text: "Intro" }, { id: "h1", type: "heading", heading_level: 1, order: 1, text: "Section A" }, { id: "p1", type: "paragraph", order: 2, text: "Original words" }] },
    { pageNumber: 2, width: 100, height: 200, elements: [{ id: "table", type: "table", order: 0, rows: [["a", "b"]] }, { id: "h2", type: "heading", heading_level: 2, order: 1, text: "Section B" }] },
  ];
  const original = JSON.stringify(pages);
  expect(buildReadingElements(pages).map((element) => [element.id, element.__pageNumber])).toEqual([["intro", 1], ["h1", 1], ["p1", 1], ["table", 2], ["h2", 2]]);
  expect(JSON.stringify(pages)).toBe(original);
});

test("does not invent headings or rewrite text for documents without headings", () => {
  const pages: StructuredPageDto[] = [{ pageNumber: 1, width: 0, height: 0, elements: [{ id: "p", type: "paragraph", order: 0, text: "Unchanged content" }] }];
  expect(buildReadingElements(pages)[0]?.text).toBe("Unchanged content");
  expect(buildReadingElements([])).toEqual([]);
});

test("continuous reading retains every page and late-search source aliases without a page limit", () => {
  const pages: StructuredPageDto[] = Array.from({ length: 20 }, (_, index) => ({ pageNumber: index + 1, width: 600, height: 840, elements: [{ id: `p${index}`, source_element_ids: [`raw${index}`], type: "paragraph", order: 0, text: `Original page ${index + 1}` }] }));
  const original = JSON.stringify(pages);
  const elements = buildReadingElements(pages);
  expect(elements).toHaveLength(20);
  expect(elements.at(-1)).toMatchObject({ text: "Original page 20", __pageNumber: 20, __sourceElementIds: ["p19", "raw19"] });
  expect(JSON.stringify(pages)).toBe(original);
});

test("retains source alignment and emphasis with safe readable spacing", () => {
  expect(documentReaderBlockStyle({ type: "heading", heading_level: 1, style: { alignment: "center", bold: true, fontSize: 18 } })).toMatchObject({ textAlign: "center", fontWeight: "bold", fontSize: "clamp(1rem, 1.5rem, 2rem)" });
  expect(documentReaderBlockStyle({ type: "paragraph", style: { alignment: "justify", firstLineIndent: 24, spaceBefore: 0, italic: true } })).toMatchObject({ textAlign: "justify", textIndent: "min(24pt, 8%)", marginTop: "0pt", fontStyle: "italic" });
  expect(documentReaderBlockStyle({ type: "paragraph", line_id: "pdf-line" })).toMatchObject({ margin: "6px 0", lineHeight: 1.6, textAlign: "justify" });
});

test("normalizes centered body paragraphs without centering lists or changing heading alignment", () => {
  expect(documentReaderBlockStyle({ type: "paragraph" })).toMatchObject({ textAlign: "justify", textAlignLast: "start", textIndent: "1.5em" });
  expect(documentReaderBlockStyle({ type: "paragraph", style: { alignment: "center", bold: false, firstLineIndent: 0 } })).toMatchObject({ textAlign: "justify", textAlignLast: "start", textIndent: "min(0pt, 8%)" });
  expect(documentReaderBlockStyle({ type: "heading", heading_level: 1, style: { alignment: "center" } }).textAlign).toBe("center");
  expect(documentReaderBlockStyle({ type: "list", style: { alignment: "center" } }).textAlign).toBe("justify");
  expect(documentReaderBlockStyle({ type: "list", line_id: "pdf-list", style: { alignment: "center", indentLeft: 0, firstLineIndent: 0 } })).toMatchObject({ textAlign: "justify", textAlignLast: "start", paddingLeft: "24px", textIndent: "-16px", whiteSpace: "normal" });
  expect(documentReaderBlockStyle({ type: "paragraph", style: { alignment: "right", italic: true } })).toMatchObject({ textAlign: "right", textAlignLast: "auto", textIndent: 0, fontStyle: "italic" });
});

test("ignores inferred PDF line centering and per-line source indentation while preserving emphasis", () => {
  expect(documentReaderBlockStyle({ type: "paragraph", line_id: "pdf-line", style: { alignment: "center", indentLeft: 48, indentRight: 48, firstLineIndent: 20, spaceBefore: 20, spaceAfter: 12, bold: true } })).toMatchObject({ textAlign: "justify", textIndent: 0, paddingLeft: 0, paddingRight: 0, margin: "6px 0", fontWeight: "bold", lineHeight: 1.6 });
  const style = documentReaderBlockStyle({ type: "paragraph", line_id: "pdf-line", style: { alignment: "right", spaceBefore: 20 } });
  expect(style.textAlign).toBe("justify");
  expect(style.marginTop).toBeUndefined();
});

test("bounds malformed source geometry and hanging indentation on narrow screens", () => {
  expect(documentReaderBlockStyle({ type: "paragraph", style: { fontSize: 1000, indentLeft: 1000, spaceBefore: 1000, lineSpacing: 5, firstLineIndent: -1000 } })).toMatchObject({ paddingLeft: "min(36pt, 8%)", textIndent: "max(-36pt, -8%)", marginTop: "24pt", lineHeight: 1.9 });
  const invalid = documentReaderBlockStyle({ type: "paragraph", style: { fontSize: NaN, spaceAfter: Infinity, indentLeft: -10, lineSpacing: NaN } });
  expect(invalid.fontSize).toBeUndefined();
  expect(invalid.marginBottom).toBeUndefined();
  expect(invalid.paddingLeft).toBeUndefined();
});

test("separates a spaced diagram from an adjacent grid and retains its source id", () => {
  const page:StructuredPageDto={pageNumber:1,width:600,height:800,elements:[
    {id:"data",order:1,type:"table",rows:[["X","Y"],["1","2"]],bbox:[50,400,550,500]},
    {id:"graph",order:2,type:"table",rows:[["A","B","C"],["D","E"]],bbox:[50,100,550,170]},
  ]};
  const result=buildReadingElements([page],"PDF");
  expect(result.map(e=>e.type)).toEqual(["table","image"]);
  expect(result[1]).toMatchObject({media_ref:"pdf-page-1",__sourceElementIds:["graph"]});
  expect(buildReadingElements([page],"DOCX")[1]!.type).toBe("table");
});
