import type { NormalizedTableRowDto } from "@document-rag/contracts";
import type { ChunkContentType, ExtractedBlock, StructuredDocument, StructuredElement } from "./types";
import { sectionMetadata } from "./Chunker";
import { normalizeReadableText } from "../../common/text/normalizeReadableText";
import { headingMatch } from "./StructureDetection";

type SemanticChunk = { text: string; element_ids: string[]; content_type: ChunkContentType; page: number } & Omit<ExtractedBlock, "content" | "page_from" | "page_to" | "element_ids" | "content_type">;

export class SemanticConverter {
  convert(document: StructuredDocument): SemanticChunk[] {
    const semanticChunks: SemanticChunk[] = [];
    const repeatedMarginText = this.repeatedMarginText(document);
    let headings: Array<{ level: number; text: string }> = [];
    for (const page of document.pages) for (const element of [...page.elements].sort((a, b) => a.order - b.order)) {
      // Embedded Word pictures are display media, including legacy OCR results.
      // PDF scan page OCR has a pdf-page media reference and remains searchable.
      if (element.type === "image" && element.media_ref?.startsWith("docx-")) continue;
      if (element.type === "table" && element.normalized_rows?.length) {
        const headingPath = headings.map((item) => item.text);
        let dataRow = 0;
        for (const row of element.normalized_rows) {
          if (row.type !== "data") continue;
          dataRow += 1;
          const rowNumber = element.source_type === "spreadsheet" ? (element.row_from ?? 1) + row.source_row_index : dataRow;
          const readableText = normalizeReadableText(this.normalizedTableRowText(element, row)).trim();
          if (!readableText) continue;
          semanticChunks.push({
            text: readableText,
            element_ids: [row.source_element_id],
            content_type: "table_row",
            page: row.page,
            table_id: element.id,
            source_row_ids: [row.id],
            row_from: rowNumber,
            row_to: rowNumber,
            ...(headingPath.length ? { heading_path: headingPath, ...sectionMetadata(headingPath.at(-1)!) } : {}),
            source_location: element.source_type === "spreadsheet" ? `sheet:${element.sheet_name}${element.range ? `!${element.range}` : ""}` : `page:${row.page}`,
            ...(element.source_type ? { source_type: element.source_type } : {}), ...(element.sheet_name ? { sheet_name: element.sheet_name } : {}),
            ...(element.range ? { range: element.range } : {}), ...(element.column_from ? { column_from: element.column_from } : {}), ...(element.column_to ? { column_to: element.column_to } : {}),
          });
        }
        continue;
      }
      const sourceText = (element.text || "").normalize("NFC").trim();
      const rawText = element.type === "heading" ? sourceText : normalizeReadableText(sourceText).trim();
      if (rawText && repeatedMarginText.has(rawText)) continue;
      let semanticText = rawText;
      if (element.type === "heading") {
        const parsed = headingMatch(rawText, element.heading_level);
        let level = parsed?.level ?? 1;
        if (element.heading_level === undefined && /^\d+(?:\.\d+)*(?:[.)]|[-–—])?\s+/u.test(rawText) && headings[0]?.text.match(/^[IVXLCDM]+[.)]\s+/iu)) level += 1;
        headings = [...headings.filter((item) => item.level < level), { level, text: rawText }];
      } else if (element.type === "table") semanticText = this.tableText(element);
      const readableText = element.type === "heading" ? semanticText.normalize("NFC").trim() : normalizeReadableText(semanticText).trim();
      if (!readableText) continue;
      const headingPath = headings.map((item) => item.text);
      semanticChunks.push({
        text: readableText, element_ids: [...new Set([element.id, ...(element.source_element_ids ?? [])])], content_type: element.type, page: page.pageNumber,
        ...(headingPath.length ? { heading_path: headingPath, ...sectionMetadata(headingPath.at(-1)!) } : {}),
        source_location: element.source_type === "spreadsheet" ? `sheet:${element.sheet_name}${element.range ? `!${element.range}` : ""}` : `page:${page.pageNumber}`,
        ...(element.source_type ? { source_type: element.source_type } : {}), ...(element.sheet_name ? { sheet_name: element.sheet_name } : {}),
        ...(element.range ? { range: element.range } : {}), ...(element.row_from ? { row_from: element.row_from } : {}), ...(element.row_to ? { row_to: element.row_to } : {}),
        ...(element.column_from ? { column_from: element.column_from } : {}), ...(element.column_to ? { column_to: element.column_to } : {})
      });
    }
    return semanticChunks;
  }

  private normalizedTableRowText(element: StructuredElement, row: NormalizedTableRowDto): string {
    const lines = [element.caption ? `Bảng: ${element.caption}.` : "Bảng dữ liệu."];
    if (element.source_type === "spreadsheet") {
      const firstRow = element.cells?.[0]?.filter((cell) => cell.text.trim()) ?? [];
      if (firstRow.length === 1 && (firstRow[0]!.colspan ?? 1) > 1) lines[0] = `Bảng: ${firstRow[0]!.text}.`;
    }
    if (row.context) {
      if (row.context.name) lines.push(`${row.context.label}: ${row.context.name}.`);
      else lines.push(`${row.context.text}.`);
      if (row.context.code) lines.push(`Mã ${row.context.label.toLocaleLowerCase("vi-VN")}: ${row.context.code}.`);
    }
    lines.push("Bản ghi:");
    for (const cell of row.cells) {
      if (!cell.text.trim()) continue;
      const label = element.headers?.find((header) => header.column === cell.column)?.text || `Cột ${cell.column + 1}`;
      lines.push(`${label}: ${cell.text}.`);
    }
    return lines.join("\n").normalize("NFC");
  }

  private tableText(element: StructuredElement): string {
    const rows = this.expandedRows(element);
    if (!rows.length) return element.text || "";
    const prefix = [element.sheet_name ? `Sheet: ${element.sheet_name}` : undefined, element.caption ? `Bảng: ${element.caption}` : "Bảng dữ liệu:"].filter(Boolean).join("\n");
    if (rows.length === 1) return `${prefix}\n${rows[0]!.join(" | ")}`;
    const header = rows[0]!;
    const start = element.row_from ?? 1;
    return `${prefix}\n${rows.slice(1).map((row, index) => `Dòng ${start + index + 1}: ${header.map((name, column) => `${name || `Cột ${column + 1}`}: ${row[column] || ""}`).join(", ")}`).join("\n")}`;
  }

  private expandedRows(element: StructuredElement): string[][] {
    if (!element.cells?.length) return element.rows || [];
    const result = (element.rows || []).map((row) => [...row]);
    for (const row of element.cells) for (const cell of row) {
      const baseRow = cell.row - 1 - (element.row_from ? element.row_from - 1 : 0);
      const baseColumn = cell.column - 1 - (element.column_from ? element.column_from - 1 : 0);
      for (let dr = 0; dr < (cell.rowspan ?? 1); dr += 1) for (let dc = 0; dc < (cell.colspan ?? 1); dc += 1) {
        if (baseRow + dr < 0 || baseColumn + dc < 0) continue;
        result[baseRow + dr] ??= [];
        if (!result[baseRow + dr]![baseColumn + dc]) result[baseRow + dr]![baseColumn + dc] = cell.text;
      }
    }
    return result;
  }

  private repeatedMarginText(document: StructuredDocument): Set<string> {
    if (document.pages.length < 3) return new Set();
    const pagesByText = new Map<string, Set<number>>();
    for (const page of document.pages) for (const element of page.elements) {
      const text = (element.text || "").normalize("NFC").trim(); const bbox = element.bbox;
      if (!text || text.length > 160 || !bbox || !page.height || (bbox[1] > page.height * 0.1 && bbox[3] < page.height * 0.9)) continue;
      const pageNumbers = pagesByText.get(text) ?? new Set<number>(); pageNumbers.add(page.pageNumber); pagesByText.set(text, pageNumbers);
    }
    const minimumPages = Math.max(3, Math.ceil(document.pages.length * 0.6));
    return new Set([...pagesByText].filter(([, pages]) => pages.size >= minimumPages).map(([text]) => text));
  }
}
