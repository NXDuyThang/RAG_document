import { chunkBlocks } from "../../src/domain/processing/Chunker";
import { SemanticConverter } from "../../src/domain/processing/SemanticConverter";
import { normalizeTableHeader, TableNormalizer } from "../../src/domain/processing/TableNormalizer";
import type { StructuredDocument } from "../../src/domain/processing/types";
import type { StructuredElement } from "../../src/domain/processing/types";

const headers = ["Stt", "Mã SV", "Họ tên", "Lớp"];

test("reindexes a spreadsheet with a merged title and blank rows using the actual column headers", () => {
  const d = documentWithTables([{ page: 1, id: "sheet-1", rows: [] }]);
  const table = d.pages[0]!.elements[0]!;
  const cells: NonNullable<StructuredElement["cells"]> = [
    [{ text: "Bảng chấm công", row: 1, column: 1, colspan: 4, is_header: true }],
    ["Mã", "Thực làm", "Ngày phép", "Công có lương"].map((text, i) => ({ text, row: 5, column: i + 1 })),
    ["NV02", "20", "1", "21"].map((text, i) => ({ text, row: 7, column: i + 1 })),
  ];
  Object.assign(table, { source_type: "spreadsheet", sheet_name: "Theo dõi", row_from: 1, range: "A1:D7", cells, rows: cells.map(row => row.map(cell => cell.text)) });
  const normalizer = new TableNormalizer();
  const normalized = normalizer.normalize(normalizer.normalize(d), { force: true });
  const chunks = new SemanticConverter().convert(normalized);
  expect(chunks).toHaveLength(1);
  expect(chunks[0]).toMatchObject({ source_type: "spreadsheet", row_from: 7, row_to: 7 });
  expect(chunks[0]!.text).toContain("Bảng: Bảng chấm công");
  expect(chunks[0]!.text).toContain("Công có lương: 21.");
});

function documentWithTables(tables: Array<{ page: number; id: string; rows: string[][] }>): StructuredDocument {
  const pages = [...new Set(tables.map((table) => table.page))].map((pageNumber) => ({
    pageNumber, width: 800, height: 1000,
    elements: tables.filter((table) => table.page === pageNumber).map((table, order) => ({ id: table.id, type: "table" as const, order: order + 1, text: "", rows: table.rows, bbox: [0, 0, 800, 900] as [number, number, number, number], source_type: "document" as const })),
  }));
  return { documentId: "64c000000000000000000001", type: "structured_document", parserVersion: "test", pages };
}

function normalizedTable(document: StructuredDocument) {
  return new TableNormalizer().normalize(document, { force: true }).pages.flatMap((page) => page.elements).find((element) => element.type === "table")!;
}

function dataValues(table: ReturnType<typeof normalizedTable>, rowIndex = 0) {
  const row = table.normalized_rows?.filter((item) => item.type === "data")[rowIndex]!;
  return Object.fromEntries(row.cells.map((cell) => [table.headers?.find((header) => header.column === cell.column)?.text, cell.text]));
}

test("repairs a 13-digit student id and name merged into the student-id column", () => {
  const table = normalizedTable(documentWithTables([{ page: 1, id: "p1-camelot-0", rows: [headers, ["1", "2224801030009 Nguyễn Vinh Quang", "", "D22KTPM01"]] }]));
  expect(dataValues(table)).toEqual({ Stt: "1", "Mã SV": "2224801030009", "Họ tên": "Nguyễn Vinh Quang", "Lớp": "D22KTPM01" });
});

test("joins a Unicode combining sequence split across the student-id and name cells", () => {
  const table = normalizedTable(documentWithTables([{ page: 1, id: "p1-camelot-0", rows: [headers, ["11", "2224801030144 Trâ", "̀n Thanh Phương", "D22KTPM01"]] }]));
  expect(dataValues(table)).toMatchObject({ "Mã SV": "2224801030144", "Họ tên": "Trần Thanh Phương" });
  expect(dataValues(table)["Họ tên"]).toBe(dataValues(table)["Họ tên"].normalize("NFC"));
});

test("removes parser whitespace before a combining mark inside a table cell", () => {
  const table = normalizedTable(documentWithTables([{ page: 1, id: "source", rows: [headers, ["55", "2224801030404 Nguyê", "̃n Văn Cươ\ǹng", "D22KTPM01"]] }]));
  expect(dataValues(table)).toMatchObject({ "Mã SV": "2224801030404", "Họ tên": "Nguyễn Văn Cường" });
});

test("turns a labeled sparse row into one merged group-header cell", () => {
  const row = ["Lớp: ĐH Kỹ thuật Phần mềm (D22KTPM01)", ...Array(14).fill("")];
  const table = normalizedTable(documentWithTables([{ page: 1, id: "p1-camelot-0", rows: [[...headers, ...Array(11).fill("")], row] }]));
  const group = table.normalized_rows?.[0];
  expect(group).toMatchObject({ type: "group_header", cells: [{ column: 0, text: row[0], rowspan: 1, colspan: 15 }], context: { label: "Lớp", name: "ĐH Kỹ thuật Phần mềm", code: "D22KTPM01" } });
  expect(group?.cells).toHaveLength(1);
});

test("normalizes line breaks and whitespace in table headers", () => {
  expect(normalizeTableHeader("  Số đăng\n  ký  ")).toBe("Số đăng ký");
});

test("merges continuation tables on consecutive pages and keeps 55 stable row ids with page provenance", () => {
  const page1Rows = Array.from({ length: 46 }, (_, index) => [String(index + 1), `222480103${String(index).padStart(4, "0")}`, `Sinh viên ${index + 1}`, "D22KTPM01"]);
  const page2Rows = Array.from({ length: 9 }, (_, index) => [String(index + 47), `222480103${String(index + 46).padStart(4, "0")}`, `Sinh viên ${index + 47}`, "D22KTPM01"]);
  const normalized = new TableNormalizer().normalize(documentWithTables([
    { page: 1, id: "p1-camelot-0", rows: [headers, ...page1Rows] },
    { page: 2, id: "p2-camelot-1", rows: [headers, ...page2Rows] },
  ]), { force: true });
  const tables = normalized.pages.flatMap((page) => page.elements).filter((element) => element.type === "table");
  expect(tables).toHaveLength(1);
  expect(tables[0]).toMatchObject({ id: "table-1", page_from: 1, page_to: 2, source_element_ids: ["p1-camelot-0", "p2-camelot-1"] });
  const dataRows = tables[0]?.normalized_rows?.filter((row) => row.type === "data") ?? [];
  expect(dataRows).toHaveLength(55);
  expect(dataRows[0]).toMatchObject({ id: "table-1-r1", page: 1, source_element_id: "p1-camelot-0", source_row_index: 1 });
  expect(dataRows[46]).toMatchObject({ id: "table-1-r47", page: 2, source_element_id: "p2-camelot-1", source_row_index: 1 });
  expect(dataRows.some((row) => row.raw_cells.join("|") === headers.join("|"))).toBe(false);
});

test("does not merge consecutive same-schema tables when an available ordinal resets", () => {
  const normalized = new TableNormalizer().normalize(documentWithTables([
    { page: 1, id: "first", rows: [headers, ["1", "2224801030001", "Một", "A"]] },
    { page: 2, id: "second", rows: [headers, ["1", "2224801030002", "Hai", "B"]] },
  ]), { force: true });
  expect(normalized.pages.flatMap((page) => page.elements).filter((element) => element.type === "table")).toHaveLength(2);
});

test("preserves a real empty data cell instead of treating it as merged coverage", () => {
  const table = normalizedTable(documentWithTables([{ page: 1, id: "source", rows: [["Mã", "Ngày duyệt"], ["D22", ""]] }]));
  const row = table.normalized_rows?.find((item) => item.type === "data");
  expect(row?.cells).toEqual([{ column: 0, text: "D22", rowspan: 1, colspan: 1 }, { column: 1, text: "", rowspan: 1, colspan: 1 }]);
});

test("marks an ambiguous student-id row for review without inventing a split", () => {
  const raw = ["1", "123 Nguyễn Chưa Rõ", "", "D22KTPM01"];
  const table = normalizedTable(documentWithTables([{ page: 1, id: "source", rows: [headers, raw] }]));
  expect(table.normalized_rows?.[0]).toMatchObject({ normalization_status: "needs_review", raw_cells: raw });
  expect(dataValues(table)["Mã SV"]).toBe("123 Nguyễn Chưa Rõ");
});

test("creates one atomic semantic chunk per normalized data row without cross-row overlap", () => {
  const source = documentWithTables([{ page: 1, id: "p1-camelot-0", rows: [headers, ["Lớp: ĐH Kỹ thuật Phần mềm (D22KTPM01)", "", "", ""], ["1", "2224801030009 Nguyễn Vinh Quang", "", "D22KTPM01"], ["2", "2224801030010", "Nguyễn Văn Cường", "D22KTPM01"]] }]);
  const semantic = new SemanticConverter().convert(new TableNormalizer().normalize(source, { force: true }));
  expect(semantic).toHaveLength(2);
  expect(semantic[0]).toMatchObject({ content_type: "table_row", table_id: "table-1", source_row_ids: ["table-1-r1"], element_ids: ["p1-camelot-0"], page: 1, row_from: 1, row_to: 1 });
  expect(semantic[0]?.text).toContain("Mã SV: 2224801030009.");
  expect(semantic[0]?.text).toContain("Họ tên: Nguyễn Vinh Quang.");
  expect(semantic[0]?.text).toContain("Mã lớp: D22KTPM01.");
  const chunks = chunkBlocks(semantic.map((row) => ({ ...row, content: row.text, page_from: row.page, page_to: row.page })), 700, 100);
  expect(chunks).toHaveLength(2);
  expect(chunks[0]).toMatchObject({ content_type: "table_row", source_row_ids: ["table-1-r1"], row_from: 1, row_to: 1 });
  expect(chunks[1]).toMatchObject({ content_type: "table_row", source_row_ids: ["table-1-r2"], row_from: 2, row_to: 2 });
  expect(chunks[0]?.content).not.toContain("Nguyễn Văn Cường");
  expect(chunks[1]?.content).not.toContain("Nguyễn Vinh Quang");
});
import { recoverPdfColumns } from "../../src/domain/processing/TableNormalizer";

test("recovers a legacy PDF grid only with aligned headers and unambiguous cell boundaries", () => {
  const doc = documentWithTables([{page: 1, id: "table-1", rows: [["Thu\n1\n2\n+1"], ["Chi\n(3)\n(4)\n(1)"]]}]);
  const elements = doc.pages[0]!.elements;
  elements.unshift(...["Loại", "Dự kiến", "Thực tế", "Chênh lệch"].map((text, i): StructuredElement => ({
    id: "p" + i, order: i, type: "paragraph", text, bbox: [i * 100, 910, i * 100 + 80, 925],
  })));
  const result = recoverPdfColumns(doc);
  expect(result.pages[0]!.elements).toHaveLength(1);
  expect(result.pages[0]!.elements[0]!.rows).toEqual([
    ["Loại", "Dự kiến", "Thực tế", "Chênh lệch"], ["Thu", "1", "2", "+1"], ["Chi", "(3)", "(4)", "(1)"],
  ]);
  expect(recoverPdfColumns(result)).toBe(result);
  expect(recoverPdfColumns({...doc, revision: 1}).pages).toBe(doc.pages);
  elements.at(-1)!.rows!.push(["wrapped\ncell"]);
  expect(recoverPdfColumns(doc)).toBe(doc);
});

test("keeps wrapped text and arrows in the source column, refuses missing words", () => {
  const doc = documentWithTables([{page:1,id:"grid",rows:[["A\nB →\nC\nD"],["E\nF\nG\nH"]]}]);
  const elements = doc.pages[0]!.elements;
  elements.unshift(...["First","Second","Third"].map((text,i):StructuredElement=>({
    id:"h"+i,order:i,type:"paragraph",text,bbox:[i*100,910,i*100+80,920],
  })));
  const positions = new Map([[1,["A","B →","C","D","E","F","G","H"].map((text,i)=>({
    text,x:[0,100,200,100,0,100,200,200][i]!,y:[880,880,880,866,840,840,840,826][i]!,
  }))]]);
  expect(recoverPdfColumns(doc,positions).pages[0]!.elements[0]!.rows).toEqual([
    ["First","Second","Third"],["A","B → D","C"],["E","F","G H"],
  ]);
  positions.get(1)!.pop();
  expect(recoverPdfColumns(doc,positions)).toBe(doc);
});

test("separates hierarchy rows preceding a contiguous directory without losing labels", () => {
  const rows = [["Team","Lead","Phone"],["A","B","C"],["Office","Contact","Scope"],
    ...["A","B","C"].map((v,i)=>[v+" / "+(100+i),v+"@example.org","Area"])];
  const doc=documentWithTables([{page:1,id:"grid",rows}]);
  const parts=recoverPdfColumns(doc).pages[0]!.elements;
  expect(parts.map(e=>e.type)).toEqual(["paragraph","paragraph","table"]);
  expect(parts[0]!.text).toContain("Lead");
  expect(parts[2]!.rows).toEqual(rows.slice(2));
});
