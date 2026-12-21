interface SourceCell {
  text: string;
  row: number;
  column: number;
  rowspan?: number;
  colspan?: number;
  is_header?: boolean;
  style?: PresentationStyle;
}

interface PresentationStyle { bold?: boolean; italic?: boolean; underline?: boolean; alignment?: "left" | "center" | "right" | "justify"; fontSize?: number }

interface PresentationTableElement {
  id: string;
  rows: string[][];
  cells?: SourceCell[][];
  headers?: Array<{ column: number; text: string }>;
  normalized_rows?: Array<{
    id: string;
    type: "group_header" | "data";
    page: number;
    cells: Array<{ column: number; text: string; rowspan: number; colspan: number; style?: PresentationStyle }>;
  }>;
}

export interface PresentationCell {
  column: number;
  text: string;
  rowspan: number;
  colspan: number;
  style?: PresentationStyle;
}

export interface PresentationRow {
  id: string;
  type: "header" | "group_header" | "data";
  page?: number;
  cells: PresentationCell[];
}

export function hasAdjacentPreviousTable(lastTableIndex: number, elementCount: number): boolean {
  return lastTableIndex >= 0 && lastTableIndex === elementCount - 1;
}

export function normalizedPresentationRows(element: PresentationTableElement): PresentationRow[] {
  if (element.headers?.length && element.normalized_rows?.length) {
    const headers = [...element.headers].sort((left, right) => left.column - right.column);
    const headerRowNumber = element.cells?.flat().find((cell) => cell.is_header)?.row;
    const sourceHeaderCells = headerRowNumber === undefined ? [] : (element.cells?.flat().filter((cell) => cell.row === headerRowNumber) ?? []);
    const columnOffset = sourceHeaderCells.length ? Math.min(...sourceHeaderCells.map((cell) => cell.column)) : 1;
    const coveredHeaderColumns = new Set<number>();
    const mergedHeaders = [...sourceHeaderCells].sort((left, right) => left.column - right.column).flatMap((cell) => {
      const column = cell.column - columnOffset;
      if (coveredHeaderColumns.has(column)) return [];
      const colspan = cell.colspan ?? 1;
      for (let offset = 1; offset < colspan; offset += 1) coveredHeaderColumns.add(column + offset);
      return [{ column, text: cell.text, rowspan: cell.rowspan ?? 1, colspan, ...(cell.style ? { style: cell.style } : {}) }];
    });
    // A single merged banner can precede the actual column headings.
    const banner = mergedHeaders.length === 1 && mergedHeaders[0]!.colspan > 1 &&
      new Set(headers.map(header => header.text.trim()).filter(Boolean)).size > 1;
    const rows: PresentationRow[] = [
      ...(banner ? [{ id: element.id + "-title", type: "group_header" as const, cells: mergedHeaders }] : []),
      {
        id: `${element.id}-header`,
        type: "header",
        cells: mergedHeaders.length && !banner ? mergedHeaders : headers.map((header) => ({ column: header.column, text: header.text, rowspan: 1, colspan: 1 })),
      },
      ...element.normalized_rows.filter((row, index) => {
        if (!banner || index !== 0 || row.type !== "group_header") return true;
        const labels = row.cells.map(cell => cell.text.trim()).filter(Boolean);
        return labels.length !== 1 || labels[0] !== mergedHeaders[0]!.text.trim();
      }).map((row) => ({
        id: row.id,
        type: row.type,
        page: row.page,
        cells: [...row.cells].sort((left, right) => left.column - right.column),
      })),
    ];
    const visibleColumnCount = Math.max(1, ...rows.flatMap((row) => row.cells.filter((cell) => cell.text.trim()).map((cell) => cell.column + cell.colspan)));
    return rows.map((row) => ({
      ...row,
      cells: row.cells.filter((cell) => cell.column < visibleColumnCount).map((cell) => ({ ...cell, colspan: Math.min(cell.colspan, visibleColumnCount - cell.column) })),
    }));
  }
  const visibleColumnCount = Math.max(1, ...element.rows.flatMap((row) => row.map((text, column) => text.trim() ? column + 1 : 0)));
  return element.rows.map((row, rowIndex) => ({
    id: `${element.id}-raw-${rowIndex}`,
    type: rowIndex === 0 && element.rows.length > 1 ? "header" as const : "data" as const,
    cells: row.slice(0, visibleColumnCount).map((text, column) => ({ column, text, rowspan: 1, colspan: 1 })),
  }));
}
