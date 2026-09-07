import { hasAdjacentPreviousTable, normalizedPresentationRows } from "../../../web/src/components/structuredTablePresentation";

test("does not merge the first spreadsheet table with a missing predecessor", () => {
  expect(hasAdjacentPreviousTable(-1, 0)).toBe(false);
  expect(hasAdjacentPreviousTable(0, 1)).toBe(true);
  expect(hasAdjacentPreviousTable(0, 2)).toBe(false);
});

test("trims legacy trailing empty spreadsheet columns and restores merged header coverage", () => {
  const title = "NGÂN HÀNG ĐỀ DỰ ÁN";
  const headers = Array.from({ length: 26 }, (_, column) => ({ column, text: column < 9 ? title : "" }));
  const sourceHeader = Array.from({ length: 26 }, (_, column) => ({
    text: column < 9 ? title : "",
    row: 1,
    column: column + 1,
    is_header: true,
    ...(column === 0 ? { colspan: 9 } : {}),
  }));
  const normalizedCells = Array.from({ length: 26 }, (_, column) => ({ column, text: column < 9 ? `C${column + 1}` : "", rowspan: 1, colspan: 1 }));
  const rows = normalizedPresentationRows({
    id: "sheet-1-range-A1:Z265",
    rows: [Array.from({ length: 26 }, (_, column) => column < 9 ? title : "")],
    cells: [sourceHeader],
    headers,
    normalized_rows: [{ id: "row-1", type: "data", page: 1, cells: normalizedCells }],
  });

  expect(rows[0]?.cells).toEqual([{ column: 0, text: title, rowspan: 1, colspan: 9 }]);
  expect(rows[1]?.cells).toHaveLength(9);
  expect(Math.max(...rows.flatMap((row) => row.cells.map((cell) => cell.column + cell.colspan)))).toBe(9);
});
