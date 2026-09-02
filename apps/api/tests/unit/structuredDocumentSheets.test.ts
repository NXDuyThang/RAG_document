import type { StructuredPageDto } from "@document-rag/contracts";
import { getStructuredSpreadsheetSheets, selectStructuredPages } from "../../../web/src/components/structuredDocumentSheets";

const spreadsheetPages: StructuredPageDto[] = [
  { pageNumber: 1, width: 26, height: 265, elements: [{ id: "sheet-1", type: "table", order: 1, rows: [["A"]], source_type: "spreadsheet", sheet_name: "Ngân Hàng Đề", range: "A1:Z265" }] },
  { pageNumber: 2, width: 8, height: 16, elements: [{ id: "sheet-2", type: "table", order: 1, rows: [["B"]], source_type: "spreadsheet", sheet_name: "Sheet2", range: "A1:H16" }] },
  { pageNumber: 3, width: 4, height: 21, elements: [{ id: "sheet-3", type: "table", order: 1, rows: [["C"]], source_type: "spreadsheet", sheet_name: "Sheet1", range: "A1:D21" }] },
];

test("keeps each spreadsheet page as a separately named sheet", () => {
  expect(getStructuredSpreadsheetSheets(spreadsheetPages).map(({ pageNumber, name }) => ({ pageNumber, name }))).toEqual([
    { pageNumber: 1, name: "Ngân Hàng Đề" },
    { pageNumber: 2, name: "Sheet2" },
    { pageNumber: 3, name: "Sheet1" },
  ]);
});

test("shows only the selected sheet and falls back safely for an invalid selection", () => {
  expect(selectStructuredPages(spreadsheetPages, 2)[0]?.pageNumber).toBe(2);
  expect(selectStructuredPages(spreadsheetPages, 999)[0]?.pageNumber).toBe(1);
});

test("opens the sheet containing an active search element", () => {
  expect(selectStructuredPages(spreadsheetPages, 1, ["sheet-3"])[0]?.pageNumber).toBe(3);
});

test("keeps all pages for non-spreadsheet structured documents", () => {
  const pages: StructuredPageDto[] = [{ pageNumber: 1, width: 800, height: 1000, elements: [{ id: "p1", type: "paragraph", order: 1, text: "Nội dung" }] }];
  expect(selectStructuredPages(pages, null)).toBe(pages);
});
