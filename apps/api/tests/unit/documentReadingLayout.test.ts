import type { StructuredPageDto } from "@document-rag/contracts";
import { buildDocumentReadingSections, buildReadingElements } from "../../../web/src/components/documentReadingLayout";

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

test("reflows sections while preserving every source element, page and order", () => {
  const pages: StructuredPageDto[] = [
    { pageNumber: 1, width: 100, height: 200, elements: [{ id: "intro", type: "paragraph", order: 0, text: "Intro" }, { id: "h1", type: "heading", heading_level: 1, order: 1, text: "Section A" }, { id: "p1", type: "paragraph", order: 2, text: "Original words" }] },
    { pageNumber: 2, width: 100, height: 200, elements: [{ id: "table", type: "table", order: 0, rows: [["a", "b"]] }, { id: "h2", type: "heading", heading_level: 2, order: 1, text: "Section B" }] },
  ];
  const original = JSON.stringify(pages);
  const sections = buildDocumentReadingSections(pages);
  expect(sections.map((section) => section.title)).toEqual(["Nội dung mở đầu", "Section A", "Section B"]);
  expect(sections.flatMap((section) => section.pages.flatMap((page) => page.elements))).toEqual(pages.flatMap((page) => page.elements));
  expect(sections[1]?.pages.map((page) => page.pageNumber)).toEqual([1, 2]);
  expect(JSON.stringify(pages)).toBe(original);
});

test("does not invent headings or rewrite text for documents without headings", () => {
  const pages: StructuredPageDto[] = [{ pageNumber: 1, width: 0, height: 0, elements: [{ id: "p", type: "paragraph", order: 0, text: "Unchanged content" }] }];
  expect(buildDocumentReadingSections(pages)[0]?.pages[0]?.elements[0]?.text).toBe("Unchanged content");
  expect(buildDocumentReadingSections([])).toEqual([]);
});

test("supports deeper headings when the source has no major heading levels", () => {
  const pages: StructuredPageDto[] = [{ pageNumber: 1, width: 0, height: 0, elements: [{ id: "h", type: "heading", heading_level: 3, order: 0, text: "Subsection" }] }];
  expect(buildDocumentReadingSections(pages)[0]?.title).toBe("Subsection");
});
