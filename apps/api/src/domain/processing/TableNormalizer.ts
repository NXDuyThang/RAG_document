import type {
  NormalizedTableCellDto,
  NormalizedTableContextDto,
  NormalizedTableHeaderDto,
  NormalizedTableRowDto,
} from "@document-rag/contracts";
import type { StructuredDocument, StructuredElement } from "./types";

type NormalizationStatus = "normalized" | "needs_review";

interface DraftRow {
  type: "group_header" | "data";
  page: number;
  sourceElementId: string;
  sourceRowIndex: number;
  cells: NormalizedTableCellDto[];
  rawCells: string[];
  status: NormalizationStatus;
  context?: NormalizedTableContextDto;
}

interface PhysicalTable {
  key: string;
  page: number;
  element: StructuredElement;
  headers: NormalizedTableHeaderDto[];
  columnCount: number;
  rawRows: string[][];
  rows: DraftRow[];
}

interface LogicalTable {
  id: string;
  firstKey: string;
  first: PhysicalTable;
  parts: PhysicalTable[];
}

const textValue = (value: string) => value
  .normalize("NFD")
  .replace(/\s+(?=\p{M})/gu, "")
  .normalize("NFC")
  .trim();
export const normalizeTableHeader = (value: string) => textValue(value).replace(/\s+/gu, " ");
const meaningful = (value: string) => /[\p{L}\p{N}]/u.test(value);
const headerKey = (value: string) => normalizeTableHeader(value).normalize("NFD").replace(/[\u0300-\u036f]/gu, "").replace(/đ/giu, "d").replace(/[^a-z0-9]/giu, "").toLowerCase();
const groupLabel = /^(?:lớp|nhóm|khoa|phòng(?:\s+ban)?|bộ\s+phận|đơn\s+vị)\s*:/iu;

function groupContext(text: string): NormalizedTableContextDto {
  const match = /^([^:]{1,50}):\s*(.*?)(?:\s*\(([^()]+)\))?\s*$/u.exec(text);
  if (!match) return { label: "Nhóm", text };
  const name = match[2]?.trim();
  const code = match[3]?.trim();
  return { label: match[1]!.trim(), text, ...(name ? { name } : {}), ...(code ? { code } : {}) };
}

function joinSplitText(left: string, right: string): string {
  if (!left) return textValue(right);
  if (!right) return textValue(left);
  const separator = /^\p{M}/u.test(right) ? "" : " ";
  return `${left}${separator}${right}`.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function repairColumnMisalignment(headers: readonly NormalizedTableHeaderDto[], values: string[]): NormalizationStatus {
  const studentIdColumn = headers.find((header) => ["masv", "masinhvien"].includes(headerKey(header.text)))?.column;
  const nameColumn = headers.find((header) => ["hoten", "hovaten", "tensinhvien"].includes(headerKey(header.text)))?.column;
  if (studentIdColumn === undefined || nameColumn === undefined) return "normalized";
  const source = values[studentIdColumn] ?? "";
  const match = /^\s*(\d{13})\s*(.*)$/u.exec(source);
  if (!match) return meaningful(source) && /\p{L}/u.test(source) && !meaningful(values[nameColumn] ?? "") ? "needs_review" : "normalized";
  const remainder = match[2] ?? "";
  values[studentIdColumn] = match[1]!;
  if (meaningful(remainder)) values[nameColumn] = joinSplitText(remainder, values[nameColumn] ?? "");
  return "normalized";
}

function expandedRows(element: StructuredElement): string[][] {
  if (element.rows?.length && (element.source_type !== "spreadsheet" || !element.cells?.length)) return element.rows.map((row) => row.map(textValue));
  const rows: string[][] = [];
  const rowOffset = element.row_from ? element.row_from - 1 : 0;
  const columnOffset = element.column_from ? element.column_from - 1 : 0;
  for (const sourceRow of element.cells ?? []) for (const cell of sourceRow) {
    const row = cell.row - 1 - rowOffset;
    const column = cell.column - 1 - columnOffset;
    if (row < 0 || column < 0) continue;
    rows[row] ??= [];
    rows[row]![column] = textValue(cell.text);
  }
  return Array.from(rows, (row) => row ?? []);
}

function richCellMaps(element: StructuredElement) {
  const origins = new Map<string, NonNullable<StructuredElement["cells"]>[number][number]>();
  const covered = new Set<string>();
  const rowOffset = element.row_from ? element.row_from - 1 : 0;
  const columnOffset = element.column_from ? element.column_from - 1 : 0;
  for (const sourceRow of element.cells ?? []) for (const cell of sourceRow) {
    const row = cell.row - 1 - rowOffset;
    const column = cell.column - 1 - columnOffset;
    if (row < 0 || column < 0) continue;
    origins.set(`${row}:${column}`, cell);
    for (let dr = 0; dr < (cell.rowspan ?? 1); dr += 1) for (let dc = 0; dc < (cell.colspan ?? 1); dc += 1) {
      if (dr || dc) covered.add(`${row + dr}:${column + dc}`);
    }
  }
  return { origins, covered };
}

function normalizedCells(element: StructuredElement, rowIndex: number, values: readonly string[], columnCount: number): NormalizedTableCellDto[] {
  const { origins, covered } = richCellMaps(element);
  const cells: NormalizedTableCellDto[] = [];
  for (let column = 0; column < columnCount; column += 1) {
    if (covered.has(`${rowIndex}:${column}`)) continue;
    const rich = origins.get(`${rowIndex}:${column}`);
    cells.push({ column, text: values[column] ?? "", rowspan: rich?.rowspan ?? 1, colspan: rich?.colspan ?? 1, ...(rich?.style ? { style: rich.style } : {}) });
  }
  return cells;
}

function physicalTable(element: StructuredElement, page: number, key: string): PhysicalTable {
  const rawRows = expandedRows(element);
  const columnCount = Math.max(1, ...rawRows.map((row) => row.length), ...(element.cells?.flat().map((cell) => cell.column - (element.column_from ?? 1) + (cell.colspan ?? 1)) ?? []));
  const explicitHeaderRow = element.cells?.flat().find((cell) => cell.is_header)?.row;
  const rowOffset = element.row_from ? element.row_from - 1 : 0;
  const explicitHeaderIndex = explicitHeaderRow === undefined ? -1 : explicitHeaderRow - 1 - rowOffset;
  const inferredHeaderIndex = rawRows.findIndex((row) => row.filter(meaningful).length >= 2);
  // Older spreadsheets flag the first used row, which may be a merged title.
  const minimumHeaderCells = Math.max(2, Math.ceil(columnCount / 2));
  const spreadsheetHeaderIndex = element.source_type === "spreadsheet" && (rawRows[explicitHeaderIndex]?.filter(meaningful).length ?? 0) <= 1
    ? rawRows.findIndex((row) => row.filter(meaningful).length >= minimumHeaderCells && row.filter((cell) => /\p{L}/u.test(cell)).length >= 2)
    : -1;
  const headerIndex = spreadsheetHeaderIndex >= 0 ? spreadsheetHeaderIndex : explicitHeaderIndex >= 0 ? explicitHeaderIndex : Math.max(0, inferredHeaderIndex);
  const headerValues = Array.from({ length: columnCount }, (_, column) => normalizeTableHeader(rawRows[headerIndex]?.[column] ?? ""));
  const headers = headerValues.map((text, column) => ({ column, text }));
  const existingRows = element.normalized_rows ?? [];
  let normalizedRowIndex = 0;
  const rows: DraftRow[] = [];

  rawRows.forEach((rawRow, sourceRowIndex) => {
    if (sourceRowIndex === headerIndex) return;
    const values = Array.from({ length: columnCount }, (_, column) => textValue(rawRow[column] ?? ""));
    if (values.every((value, column) => normalizeTableHeader(value) === headerValues[column])) return;
    const nonEmpty = values.map((value, column) => ({ value, column })).filter(({ value }) => meaningful(value));
    if (!nonEmpty.length) return;
    const rich = richCellMaps(element).origins.get(`${sourceRowIndex}:${nonEmpty[0]!.column}`);
    const inferredGroup = nonEmpty.length === 1 && nonEmpty[0]!.column === 0 && groupLabel.test(nonEmpty[0]!.value);
    const spannedGroup = nonEmpty.length === 1 && (rich?.colspan ?? 1) > 1;
    const previousRow = existingRows[normalizedRowIndex++];
    const existing = element.source_type === "spreadsheet" ? undefined : previousRow;
    const provenance = existing ? { page: existing.page, sourceElementId: existing.source_element_id, sourceRowIndex: existing.source_row_index } : { page, sourceElementId: element.source_element_ids?.[0] ?? element.id, sourceRowIndex };
    if (inferredGroup || spannedGroup) {
      const text = nonEmpty[0]!.value;
      rows.push({ type: "group_header", ...provenance, rawCells: values, status: "normalized", context: groupContext(text), cells: [{ column: nonEmpty[0]!.column, text, rowspan: rich?.rowspan ?? 1, colspan: rich?.colspan ?? columnCount }] });
      return;
    }
    const status = repairColumnMisalignment(headers, values);
    rows.push({ type: "data", ...provenance, rawCells: rawRow.map(textValue), status, cells: normalizedCells(element, sourceRowIndex, values, columnCount) });
  });

  return { key, page, element, headers, columnCount, rawRows, rows };
}

function sameSchema(left: PhysicalTable, right: PhysicalTable): boolean {
  if (left.element.source_type === "spreadsheet" || right.element.source_type === "spreadsheet") return false;
  if (left.columnCount !== right.columnCount || !left.headers.every((header, index) => header.text === right.headers[index]?.text)) return false;
  const ordinalColumn = left.headers.find((header) => ["stt", "sothutu"].includes(headerKey(header.text)))?.column;
  if (ordinalColumn === undefined) return true;
  const last = [...left.rows].reverse().find((row) => row.type === "data")?.cells.find((cell) => cell.column === ordinalColumn)?.text;
  const first = right.rows.find((row) => row.type === "data")?.cells.find((cell) => cell.column === ordinalColumn)?.text;
  if (!last || !first || !/^\d+$/u.test(last) || !/^\d+$/u.test(first)) return true;
  return Number(first) === Number(last) + 1;
}

function finalize(logical: LogicalTable): StructuredElement {
  let groupIndex = 0;
  let dataIndex = 0;
  let currentContext: NormalizedTableContextDto | undefined;
  const normalizedRows: NormalizedTableRowDto[] = [];
  for (const row of logical.parts.flatMap((part) => part.rows)) {
    if (row.type === "group_header") currentContext = row.context;
    const id = row.type === "group_header" ? `${logical.id}-group-${++groupIndex}` : `${logical.id}-r${++dataIndex}`;
    normalizedRows.push({
      id, type: row.type, page: row.page, source_element_id: row.sourceElementId, source_row_index: row.sourceRowIndex,
      cells: row.cells, raw_cells: row.rawCells, normalization_status: row.status,
      ...((row.type === "group_header" ? row.context : currentContext) ? { context: row.type === "group_header" ? row.context : currentContext } : {}),
    });
  }
  const sourceElementIds = [...new Set(logical.parts.flatMap((part) => part.element.source_element_ids ?? [part.element.id]))];
  const pageFrom = Math.min(...logical.parts.map((part) => part.element.page_from ?? part.page));
  const pageTo = Math.max(...logical.parts.map((part) => part.element.page_to ?? part.page));
  const status: NormalizationStatus = normalizedRows.some((row) => row.normalization_status === "needs_review") ? "needs_review" : "normalized";
  return {
    ...logical.first.element,
    id: logical.id,
    rows: logical.parts.flatMap((part) => part.rawRows),
    headers: logical.first.headers,
    normalized_rows: normalizedRows,
    source_element_ids: sourceElementIds,
    page_from: pageFrom,
    page_to: pageTo,
    normalization_status: status,
  };
}

export class TableNormalizer {
  normalize(document: StructuredDocument, options: { force?: boolean } = {}): StructuredDocument {
    const tables = document.pages.flatMap((page) => page.elements.filter((element) => element.type === "table"));
    if (!options.force && tables.every((table) => table.headers && table.normalized_rows && table.source_element_ids)) return document;

    const physical: PhysicalTable[] = [];
    for (const page of document.pages) for (const element of [...page.elements].sort((a, b) => a.order - b.order)) {
      if (element.type === "table") physical.push(physicalTable(element, page.pageNumber, `${page.pageNumber}:${element.id}`));
    }
    const logicalTables: LogicalTable[] = [];
    for (const part of physical) {
      const previous = logicalTables.at(-1);
      const previousPart = previous?.parts.at(-1);
      if (previous && previousPart && part.page === (previousPart.element.page_to ?? previousPart.page) + 1 && sameSchema(previousPart, part)) previous.parts.push(part);
      else logicalTables.push({ id: part.element.id.startsWith("table-") ? part.element.id : `table-${logicalTables.length + 1}`, firstKey: part.key, first: part, parts: [part] });
    }
    const firstByKey = new Map(logicalTables.map((logical) => [logical.firstKey, finalize(logical)]));
    const continuationKeys = new Set(logicalTables.flatMap((logical) => logical.parts.slice(1).map((part) => part.key)));
    return {
      ...document,
      pages: document.pages.map((page) => ({
        ...page,
        elements: page.elements.flatMap((element) => {
          if (element.type !== "table") return [element];
          const key = `${page.pageNumber}:${element.id}`;
          if (continuationKeys.has(key)) return [];
          return [firstByKey.get(key) ?? element];
        }),
      })),
    };
  }
}

export interface PdfFragment { x: number; y: number; text: string }

// Match the physical rows against all their original words before changing any cell.
export function coordinateRows(rows: string[][], columns: number[], fragments: PdfFragment[]) {
  const lines: PdfFragment[][] = [];
  for (const item of [...fragments].sort((a,b) => b.y - a.y || a.x - b.x)) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0]!.y - item.y) <= 2) line.push(item);
    else lines.push([item]);
  }
  const result: string[][] = [];
  for (const line of lines) {
    const indices = line.map(item => columns.findIndex(x => Math.abs(x - item.x) <= 2));
    if (indices.includes(-1) || new Set(indices).size !== indices.length) return;
    if (indices.length === columns.length) result.push(columns.map(() => ""));
    const row = result.at(-1);
    if (!row) return;
    line.forEach((item,i) => {
      const col = indices[i]!;
      row[col] = [row[col], item.text.trim()].filter(Boolean).join(" ");
    });
  }
  const words = (row: string[]) => row.join(" ").normalize("NFC").trim().split(/\s+/u).sort().join(" ");
  if (result.length === rows.length && result.every((row,i) => words(row) === words(rows[i]!))) return result;
}

function rebuildGrid(table: StructuredElement, rows: string[][], page: number) {
  const repaired = { ...table, rows };
  delete repaired.headers;
  delete repaired.normalized_rows;
  const key = page + ":" + table.id;
  const part = physicalTable(repaired, page, key);
  return finalize({ id: table.id, firstKey: key, first: part, parts: [part] });
}

// A contact directory may start inside a contiguous grid following a hierarchy.
// Require a stable email column and extension column across the entire suffix.
function separateDirectory(table: StructuredElement, page: number): StructuredElement[] {
  const rows = table.rows;
  if (!rows || table.cells || rows.length < 6 || !rows.every(r => r.length === rows[0]!.length)) return [table];
  const email = (s: string) => /[^\s@]+@[^\s@]+\.[^\s@]+/u.test(s);
  const extension = (s: string) => /[\s/:()-]\d{2,6}$/u.test(s);
  const contact = rows.at(-1)!.findIndex(email);
  const phone = rows.at(-1)!.findIndex(extension);
  if (contact < 0 || phone < 0 || contact === phone) return [table];
  let start = rows.length;
  while (start && email(rows[start-1]![contact]!) && extension(rows[start-1]![phone]!)) start--;
  const header = start - 1;
  if (header < 2 || rows.length - start < 3 || rows.slice(0,start).some(row => row.some(email)) ||
      !rows[header]!.every(cell => /\p{L}/u.test(cell) && !/\d/u.test(cell))) return [table];
  const context = rows.slice(0,header).map((row,i): StructuredElement => ({
    id: table.id + "-context-" + i, order: table.order, type: "paragraph",
    text: row.join(" · "), source_element_ids: [table.id],
  }));
  return [...context, rebuildGrid(table, rows.slice(header), page)];
}

// Legacy PDF grids sometimes retained cell separators but lost column boundaries.
// Only recover when an aligned header band independently confirms every row width.
export function recoverPdfColumns(document: StructuredDocument, positions = new Map<number, PdfFragment[]>()): StructuredDocument {
  if (document.revision) return document;
  let changed = false;
  const pages = document.pages.map(page => {
    const elements: StructuredElement[] = [];
    for (const table of page.elements) {
      const box = table.bbox;
      const rows = table.rows;
      if (table.type === "table" && box && !table.cells && rows && rows.length >= 2 &&
          rows.every(row => row.length === 1 && row[0]?.includes("\n"))) {
        let data = rows.map(row => row[0]!.split(/\r?\n/u).map(value => value.trim()));
        const items = positions.get(page.pageNumber);
        if (items) {
          const band = elements.filter(e => e.bbox && e.bbox[1] >= box[3] && e.bbox[1] - box[3] <= 20);
          const columns = band.map(e => e.bbox![0]);
          const inside = items.filter(t => t.x >= box[0] && t.x < box[2] && t.y >= box[1] && t.y < box[3]);
          if (columns.length >= 2) data = coordinateRows(rows, columns, inside) ?? data;
        }
        const width = data[0]!.length;
        const headers = elements.slice(-width);
        const top = headers[0]?.bbox?.[1];
        if (headers.length === width && top !== undefined && top >= box[3] && top - box[3] <= 20 &&
            headers.every((h, i) => (h.type === "paragraph" || h.type === "heading") && h.text?.trim() &&
              h.bbox && Math.abs(h.bbox[1] - top) <= 2 && h.bbox[2] <= box[2] + 2 &&
              (i ? h.bbox[0] > headers[i - 1]!.bbox![2] : Math.abs(h.bbox[0] - box[0]) <= 12)) &&
            data.every(row => row.length === width && row.every(Boolean))) {
          const repaired: StructuredElement = {
            ...table, rows: [headers.map(h => h.text!.trim()), ...data],
            bbox: [box[0], box[1], box[2], Math.max(...headers.map(h => h.bbox![3]))],
          };
          const grid = rebuildGrid(repaired, repaired.rows!, page.pageNumber);
          elements.splice(-width, width, ...separateDirectory(grid, page.pageNumber));
          changed = true;
          continue;
        }
      }
      const parts = table.type === "table" ? separateDirectory(table, page.pageNumber) : [table];
      if (parts.length > 1) changed = true;
      elements.push(...parts);
    }
    return { ...page, elements: elements.map((e,i) => ({ ...e, order: i + 1 })) };
  });
  return changed ? { ...document, pages } : document;
}
