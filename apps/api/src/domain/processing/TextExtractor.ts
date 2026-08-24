import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import * as XLSX from "xlsx";
import { execFile } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { DocumentRecord } from "../documents/types";
import type { ExtractedBlock, ExtractedDocument, TextExtractor } from "./types";
import { likelyHeading, listMarker } from "./StructureDetection";

export function normalizeExtractedText(value: string): string { const printable = [...value.normalize("NFC")].filter((character) => { const code = character.charCodeAt(0); return code === 9 || code === 10 || code === 13 || code >= 32 && code !== 127; }).join(""); return printable.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim(); }
function meaningful(content: string) { return /[\p{L}\p{N}]/u.test(content); }
export class PdfTextExtractor implements TextExtractor {
  async extract(documentId: DocumentRecord, content: Buffer): Promise<ExtractedDocument> {
    const pages: string[] = [];
    const structuredPages: import("./types").StructuredPage[] = [];

    const execFileAsync = promisify(execFile);
    let camelotTables: any[] = [];
    const tempPdfPath = path.join(os.tmpdir(), `doc_${Date.now()}.pdf`);
    const pythonExecutable = "python";
    let scriptPath = path.join(__dirname, "../../scripts/extract_tables.py");
    if (!fs.existsSync(scriptPath)) {
        scriptPath = path.join(process.cwd(), "apps/api/src/scripts/extract_tables.py");
    }

    try {
      fs.writeFileSync(tempPdfPath, content);
      const { stdout } = await execFileAsync(pythonExecutable, [scriptPath, tempPdfPath], { maxBuffer: 50 * 1024 * 1024 });
      const jsonString = stdout.split('\n').map(l => l.trim()).filter(l => l.startsWith('{')).pop() || "{}";
      const parsed = JSON.parse(jsonString);
      if (parsed.success) {
        camelotTables = parsed.tables;
        console.log(`Camelot extracted ${camelotTables.length} tables.`);
      } else if (parsed.error) {
        console.warn("Camelot extraction failed:", parsed.error);
      }
    } catch (e: any) {
      console.warn("Could not execute Camelot (Python/Ghostscript might be missing). Using fallback heuristics.", e.message);
    } finally {
      if (fs.existsSync(tempPdfPath)) {
        fs.unlinkSync(tempPdfPath);
      }
    }

    await pdfParse(content, {
      pagerender: async (pageData: any) => {
        const page = await pageData.getTextContent();
        const viewport = pageData.getViewport({ scale: 1.0 });
        const items = page.items || [];
        
        // Convert pdfjs items to simplified structure
        const textItems = items.map((item: any) => {
          const transform = item.transform || [];
          const x = transform[4] || 0;
          const y = transform[5] || 0;
          const width = item.width || 0;
          const height = item.height || 0;
          // In PDF coordinate system, origin is usually bottom-left. We might need to invert y if needed,
          // but we'll stick to original y for grouping.
          return { str: item.str, x, y, width, height, fontName: String(item.fontName || ""), hasEOL: item.hasEOL };
        });

        const pageNumber = structuredPages.length + 1;
        const tablesOnPage = camelotTables.filter(t => parseInt(t.page) === pageNumber);

        function isItemInTable(item: any, bbox: [number, number, number, number]) {
          const [tx0, ty0, tx1, ty1] = bbox;
          const cx = item.x + item.width / 2;
          const cy = item.y + item.height / 2;
          // Expand the bbox slightly to catch items on the edge
          return cx >= tx0 - 5 && cx <= tx1 + 5 && cy >= ty0 - 5 && cy <= ty1 + 5;
        }

        const validTextItems = textItems.filter((item: any) => {
           for (const t of tablesOnPage) {
               if (isItemInTable(item, t.bbox)) return false;
           }
           return true;
        });

        // Heuristic: Group items by Y coordinate (lines)
        const lines: { y: number; items: typeof validTextItems }[] = [];
        const Y_TOLERANCE = 2; // Tolerance for grouping items on the same line

        for (const item of validTextItems) {
          if (!item.str.trim()) continue;
          let foundLine = lines.find((l) => Math.abs(l.y - item.y) <= Y_TOLERANCE);
          if (!foundLine) {
            foundLine = { y: item.y, items: [] };
            lines.push(foundLine);
          }
          foundLine.items.push(item);
        }

        // Sort lines from top to bottom (highest Y is usually top in some PDFs or bottom, we sort descending to be safe if origin is bottom-left)
        lines.sort((a: any, b: any) => b.y - a.y);
        for (const line of lines) {
          line.items.sort((a: any, b: any) => a.x - b.x);
        }

        const elements: import("./types").StructuredElement[] = [];
        let order = 1;
        const fontSizes = validTextItems.map((item: any) => Number(item.height) || 0).filter(Boolean).sort((a: number, b: number) => a - b);
        const medianFontSize = fontSizes[Math.floor(fontSizes.length / 2)] || 10;
        const normalizedLines = lines.map((line) => {
          let text = "";
          let lastRight: number | undefined;
          let currentCell = "";
          const cells: string[] = [];
          for (const item of line.items) {
            if (!item.str) continue;
            const gap = lastRight === undefined ? 0 : item.x - lastRight;
            if (gap > Math.max(item.height * 2, 18)) { if (currentCell.trim()) cells.push(currentCell.trim()); currentCell = ""; text += " \t "; }
            else if (gap > Math.max(item.height * 0.1, 1.5)) { text += " "; currentCell += " "; }
            text += item.str;
            currentCell += item.str;
            lastRight = item.x + item.width;
          }
          if (currentCell.trim()) cells.push(currentCell.trim());
          const minX = Math.min(...line.items.map((item: any) => item.x));
          const maxX = Math.max(...line.items.map((item: any) => item.x + item.width));
          const minY = Math.min(...line.items.map((item: any) => item.y));
          const maxY = Math.max(...line.items.map((item: any) => item.y + item.height));
          const fontSize = Math.max(...line.items.map((item: any) => Number(item.height) || 0));
          const bold = line.items.some((item: any) => /bold|black|heavy|semibold/iu.test(item.fontName));
          return { text: normalizeExtractedText(text), cells, minX, maxX, minY, maxY, fontSize, bold };
        }).filter((line) => meaningful(line.text));
        let paragraph: typeof normalizedLines = [];
        let tableLines: typeof normalizedLines = [];
        const emitParagraph = () => {
          if (!paragraph.length) return;
          const text = paragraph.map((line) => line.text).join(" ").replace(/\s+/gu, " ").trim();
          const bbox: [number, number, number, number] = [Math.min(...paragraph.map(line => line.minX)), Math.min(...paragraph.map(line => line.minY)), Math.max(...paragraph.map(line => line.maxX)), Math.max(...paragraph.map(line => line.maxY))];
          elements.push({ id: `p${pageNumber}-e${order}`, type: "paragraph", order: order++, text, bbox, source_type: "document" });
          paragraph = [];
        };
        const emitTable = () => {
          if (!tableLines.length) return;
          if (tableLines.length < 2) { paragraph.push(...tableLines); tableLines = []; return; }
          elements.push({ id: `p${pageNumber}-e${order}`, type: "table", order: order++, text: "", rows: tableLines.map(line => line.cells), bbox: [Math.min(...tableLines.map(line => line.minX)), Math.min(...tableLines.map(line => line.minY)), Math.max(...tableLines.map(line => line.maxX)), Math.max(...tableLines.map(line => line.maxY))], source_type: "document" });
          tableLines = [];
        };
        normalizedLines.forEach((line, index) => {
          if (line.cells.length > 1) { emitParagraph(); tableLines.push(line); if (index === normalizedLines.length - 1) emitTable(); return; }
          emitTable();
          const centered = Math.abs((line.minX + line.maxX) / 2 - viewport.width / 2) <= viewport.width * 0.12;
          const heading = likelyHeading(line.text, { bold: line.bold, fontSize: line.fontSize, medianFontSize, centered });
          const marker = listMarker(line.text);
          if (heading || marker) {
            emitParagraph();
            elements.push({
              id: `p${pageNumber}-e${order}`, type: heading ? "heading" : "list", order: order++, text: line.text,
              bbox: [line.minX, line.minY, line.maxX, line.maxY], source_type: "document",
              ...(heading ? { heading_level: heading.level, heading_number: heading.number, heading_title: heading.title, style: { bold: line.bold, fontSize: Math.round(line.fontSize) } } : { list_level: 1, list_marker: marker })
            });
            return;
          }
          const previous = paragraph.at(-1);
          const verticalGap = previous ? previous.minY - line.maxY : 0;
          const indentChange = previous ? Math.abs(previous.minX - line.minX) : 0;
          if (previous && (verticalGap > medianFontSize * 0.9 || indentChange > medianFontSize * 2.5 || /[.!?:;]$/u.test(previous.text))) emitParagraph();
          paragraph.push(line);
          if (index === normalizedLines.length - 1) emitParagraph();
        });

        for (const t of tablesOnPage) {
           const [tx0, ty0, tx1, ty1] = t.bbox;
           elements.push({
              id: `p${pageNumber}-camelot-${t.index}`,
              type: "table",
              order: 0,
              text: "",
              bbox: [tx0, ty0, tx1, ty1],
              rows: t.data
           });
        }
        
        // Sort elements from top to bottom based on maxY
        elements.sort((a: any, b: any) => b.bbox[3] - a.bbox[3]);
        
        // Re-assign order
        elements.forEach((e: any, idx: number) => e.order = idx + 1);

        structuredPages.push({
          pageNumber,
          width: viewport.width,
          height: viewport.height,
          elements,
        });

        const text = elements.map(e => e.type === "table" && e.rows ? e.rows.map(r => r.join(" | ")).join("\n") : e.text).join("\n\n");
        pages.push(text);
        return text;
      }
    });

    const blocks = pages.map((text, index) => ({ 
      content: normalizeExtractedText(text), 
      page_from: index + 1, 
      page_to: index + 1, 
      source_location: `page:${index + 1}` 
    })).filter((block) => meaningful(block.content));

    const raw_text = pages.join("\n\f\n");
    const structured_document: import("./types").StructuredDocument = {
      documentId: documentId.id,
      type: "structured_document",
      parserVersion: "2.0.0",
      pages: structuredPages,
    };

    return { raw_text, blocks, structured_document };
  }
}
export class DocxTextExtractor implements TextExtractor { 
  async extract(document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> { 
    const result = await mammoth.convertToHtml({ buffer: content });
    let html = result.value;
    
    let previousHtml;
    do {
        previousHtml = html;
        html = html.replace(/<li[^>]*>((?:(?!<li).)*?)<\/li>/gis, (match, innerText) => {
            let extractedBlocks = "";
            let cleanText = innerText.replace(/<block_li[^>]*>[\s\S]*?<\/block_li>/gis, (b: string) => {
                extractedBlocks += b + "\n";
                return ""; 
            });
            cleanText = cleanText.replace(/<\/?(ul|ol)[^>]*>/gi, "");
            return `<block_li>- ${cleanText.trim()}</block_li>\n${extractedBlocks}`;
        });
    } while (html !== previousHtml);
    html = html.replace(/<\/?(ul|ol)[^>]*>/gi, "");
    
    const elements: import("./types").StructuredElement[] = [];
    let order = 1;
    
    const blockRegex = /<(table|p|h[1-6]|block_li)[^>]*>([\s\S]*?)<\/\1>/gi;
    let match;
    while ((match = blockRegex.exec(html)) !== null) {
      const tag = match[1]?.toLowerCase() || "";
      const inner = match[2] || "";
      
      if (tag === "table") {
         const rows: string[][] = [];
         const richRows: NonNullable<import("./types").StructuredElement["cells"]> = [];
         const trRegex = /<tr([^>]*)>([\s\S]*?)<\/tr>/gi;
         let trMatch;
         const rowSpans: { [col: number]: number } = {};
         
         while ((trMatch = trRegex.exec(inner)) !== null) {
            const trInner = trMatch[2] || "";
            const cells: string[] = [];
            const richCells: NonNullable<import("./types").StructuredElement["cells"]>[number] = [];
            const tdRegex = /<(td|th)([^>]*)>([\s\S]*?)<\/\1>/gi;
            let tdMatch;
            let colIndex = 0;
            
            while ((tdMatch = tdRegex.exec(trInner)) !== null) {
               // Skip columns occupied by rowspans from previous rows
               while ((rowSpans[colIndex] || 0) > 0) {
                   cells[colIndex] = ""; 
                   rowSpans[colIndex] = (rowSpans[colIndex] || 0) - 1;
                   colIndex++;
               }
               
               const attrs = tdMatch[2] || "";
               const cellHtml = tdMatch[3] || "";
               
               const colSpanMatch = /colspan="(\d+)"/i.exec(attrs);
               const rowSpanMatch = /rowspan="(\d+)"/i.exec(attrs);
               const colSpan = colSpanMatch ? parseInt(colSpanMatch[1] || "1", 10) : 1;
               const rowSpan = rowSpanMatch ? parseInt(rowSpanMatch[1] || "1", 10) : 1;
               
               let processedHtml = cellHtml.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (match: string, inner: string) => {
                   let count = 1;
                   return inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (m: string, liInner: string) => `${count++}. ${liInner}\n`);
               });
               processedHtml = processedHtml.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (match: string, inner: string) => {
                   return inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (m: string, liInner: string) => `- ${liInner}\n`);
               });
               processedHtml = processedHtml.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "$1\n");
               
               const cellText = processedHtml.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
               
               cells[colIndex] = cellText;
               richCells.push({ text: cellText, row: rows.length + 1, column: colIndex + 1, rowspan: rowSpan, colspan: colSpan, is_header: tdMatch[1]?.toLowerCase() === "th" || rows.length === 0 });
               if (rowSpan > 1) {
                   rowSpans[colIndex] = rowSpan - 1;
               }
               colIndex++;
               
               // Handle colspan > 1
               for (let i = 1; i < colSpan; i++) {
                   cells[colIndex] = ""; // fill merged columns with empty string
                   if (rowSpan > 1) {
                       rowSpans[colIndex] = rowSpan - 1;
                   }
                   colIndex++;
               }
            }
            
            // Advance any remaining rowspans at the end of the row
            while ((rowSpans[colIndex] || 0) > 0) {
                cells[colIndex] = "";
                rowSpans[colIndex] = (rowSpans[colIndex] || 0) - 1;
                colIndex++;
            }
            
            if (cells.length > 0) { rows.push(cells); richRows.push(richCells); }
         }
         if (rows.length > 0) {
            elements.push({
               id: `p1-e${order++}`,
               type: "table",
               order: order - 1,
               text: "",
               rows,
               cells: richRows,
               source_type: "document",
               bbox: [0, 0, 800, 1000]
            });
         }
      } else {
         const text = inner.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
         if (!text) continue;
         const explicitLevel = tag.startsWith("h") ? Number(tag.slice(1)) : undefined;
         const heading = likelyHeading(text, { explicitLevel });
         const marker = tag === "block_li" ? (listMarker(text) || "-") : undefined;
         
         elements.push({
            id: `p1-e${order++}`,
            type: heading ? "heading" : (marker ? "list" : "paragraph"),
            order: order - 1,
            text,
            bbox: [0, 0, 800, 1000],
            source_type: "document",
            ...(heading ? { heading_level: heading.level, heading_number: heading.number, heading_title: heading.title } : {}),
            ...(marker ? { list_level: 1, list_marker: marker } : {})
         });
      }
    }

    const structured_document: import("./types").StructuredDocument = {
      documentId: document.id,
      type: "structured_document",
      parserVersion: "2.0.0",
      pages: [{
        pageNumber: 1,
        width: 800,
        height: 1000,
        elements
      }]
    };
    
    // For raw text and blocks, we can just use the HTML text content
    const raw = elements.map(e => e.type === "table" ? (e.rows?.map(r => r.join("\t")).join("\n") || "") : e.text).join("\n\n");
    const paragraphs = raw.replace(/\r\n?/g, "\n").split(/\n{2,}/).map(normalizeExtractedText).filter(meaningful); 
    
    let headingPath: string[] = []; 
    const blocks: ExtractedBlock[] = paragraphs.map((paragraph, index) => { 
      const heading = paragraph.length <= 160 && (/^(\d+(\.\d+)*[.)]?|[IVX]+[.)]|[A-ZĐ][.)])\s+/u.test(paragraph) || paragraph === paragraph.toUpperCase()); 
      if (heading) headingPath = [paragraph]; 
      return { content: paragraph, source_location: `paragraph:${index + 1}`, heading_path: [...headingPath] }; 
    }); 

    return { raw_text: raw, blocks, structured_document }; 
  } 
}

export class DocTextExtractor implements TextExtractor { 
  async extract(document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> { 
    const extractor = new WordExtractor(); 
    const extracted = await extractor.extract(content); 
    const raw = extracted.getBody(); 
    const lines = raw.replace(/\r\n?/g, "\n").split("\n");
    
    const elements: import("./types").StructuredElement[] = [];
    let order = 1;
    let currentTable: any = null;
    
    lines.forEach((line) => {
        const normalizedLine = [...line.normalize("NFC")].filter((character) => { const code = character.charCodeAt(0); return code === 9 || code >= 32 && code !== 127; }).join("");
        
        const hasTabs = normalizedLine.includes("\t");
        
        if (hasTabs) {
            const cells = normalizedLine.split("\t").map(c => c.trim());
            const filledCells = cells.filter(c => c.length > 0);
            
            if (!currentTable) {
                if (filledCells.length > 1) {
                    currentTable = {
                        id: `p1-e${order++}`,
                        type: "table",
                        order: order - 1,
                        text: "",
                        rows: [cells],
                        bbox: [0, 0, 800, 1000]
                    };
                    elements.push(currentTable);
                } else {
                    const p = normalizedLine.replace(/[ \t]+/g, " ").trim();
                    if (p && meaningful(p)) {
                        const heading = likelyHeading(p); const marker = listMarker(p);
                        elements.push({ id: `p1-e${order++}`, type: heading ? "heading" : marker ? "list" : "paragraph", order: order - 1, text: p, bbox: [0, 0, 800, 1000], source_type: "document", ...(heading ? { heading_level: heading.level, heading_number: heading.number, heading_title: heading.title } : {}), ...(marker ? { list_level: 1, list_marker: marker } : {}) });
                    }
                }
            } else {
                const expectedCols = currentTable.rows[0].length;
                if (cells.length !== expectedCols && filledCells.length <= 1) {
                    currentTable = null;
                    const p = normalizedLine.replace(/[ \t]+/g, " ").trim();
                    if (p && meaningful(p)) {
                        const heading = likelyHeading(p); const marker = listMarker(p);
                        elements.push({ id: `p1-e${order++}`, type: heading ? "heading" : marker ? "list" : "paragraph", order: order - 1, text: p, bbox: [0, 0, 800, 1000], source_type: "document", ...(heading ? { heading_level: heading.level, heading_number: heading.number, heading_title: heading.title } : {}), ...(marker ? { list_level: 1, list_marker: marker } : {}) });
                    }
                } else {
                    currentTable.rows.push(cells);
                }
            }
        } else {
            currentTable = null;
            const p = normalizedLine.replace(/[ \t]+/g, " ").trim();
            if (p && meaningful(p)) {
                const heading = likelyHeading(p); const marker = listMarker(p);
                elements.push({
                    id: `p1-e${order++}`,
                    type: heading ? "heading" : marker ? "list" : "paragraph",
                    order: order - 1,
                    text: p,
                    bbox: [0, 0, 800, 1000], source_type: "document",
                    ...(heading ? { heading_level: heading.level, heading_number: heading.number, heading_title: heading.title } : {}), ...(marker ? { list_level: 1, list_marker: marker } : {})
                });
            }
        }
    });

    const structured_document: import("./types").StructuredDocument = {
      documentId: document.id,
      type: "structured_document",
      parserVersion: "2.0.0",
      pages: [{
        pageNumber: 1,
        width: 800,
        height: 1000,
        elements
      }]
    };
    
    const raw_text = elements.map(e => e.type === "table" ? (e.rows?.map(r => r.join("\t")).join("\n") || "") : e.text).join("\n\n");
    const paragraphs = raw_text.replace(/\r\n?/g, "\n").split(/\n{2,}/).map(normalizeExtractedText).filter(meaningful);
    
    let headingPath: string[] = []; 
    const blocks: ExtractedBlock[] = paragraphs.map((paragraph: string, index: number) => { 
      const heading = paragraph.length <= 160 && (/^(\d+(\.\d+)*[.)]?|[IVX]+[.)]|[A-ZĐ][.)])\s+/u.test(paragraph) || paragraph === paragraph.toUpperCase()); 
      if (heading) headingPath = [paragraph]; 
      return { content: paragraph, source_location: `paragraph:${index + 1}`, heading_path: [...headingPath] }; 
    }); 

    return { raw_text, blocks, structured_document }; 
  } 
}

export class XlsxTextExtractor implements TextExtractor { 
  async extract(document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> { 
    const workbook = XLSX.read(content, { type: "buffer", cellFormula: true, cellText: true, cellDates: true }); 
    const pages: string[] = []; 
    const structuredPages: import("./types").StructuredPage[] = [];
    
    for (const [sheetIndex, sheetName] of workbook.SheetNames.entries()) { 
      const worksheet = workbook.Sheets[sheetName]; 
      const reference = worksheet?.["!ref"];
      if (!worksheet || !reference) continue;
      const decoded = XLSX.utils.decode_range(reference);
      const merges = worksheet["!merges"] || [];
      const rows: string[][] = [];
      const richRows: NonNullable<import("./types").StructuredElement["cells"]> = [];
      for (let row = decoded.s.r; row <= decoded.e.r; row += 1) {
        const values: string[] = [];
        const richCells: NonNullable<import("./types").StructuredElement["cells"]>[number] = [];
        for (let column = decoded.s.c; column <= decoded.e.c; column += 1) {
          const address = XLSX.utils.encode_cell({ r: row, c: column });
          const cell = worksheet[address];
          const merge = merges.find((candidate) => row >= candidate.s.r && row <= candidate.e.r && column >= candidate.s.c && column <= candidate.e.c);
          const masterAddress = merge ? XLSX.utils.encode_cell(merge.s) : address;
          const master = worksheet[masterAddress];
          const display = String(cell?.w ?? cell?.v ?? (merge && master ? master.w ?? master.v ?? "" : ""));
          values.push(display);
          richCells.push({
            text: display, row: row + 1, column: column + 1, address,
            ...(cell?.f ? { formula: cell.f } : {}), ...(cell ? { value: cell.v as string | number | boolean | null } : {}),
            ...(merge && row === merge.s.r && column === merge.s.c ? { rowspan: merge.e.r - merge.s.r + 1, colspan: merge.e.c - merge.s.c + 1 } : {}),
            ...(row === decoded.s.r ? { is_header: true } : {})
          });
        }
        if (values.some(meaningful)) { rows.push(values); richRows.push(richCells); }
      }
      if (!rows.length) continue;
      const normalizedRange = XLSX.utils.encode_range(decoded);
      pages.push(`Sheet: ${sheetName}\n${rows.map(row => row.join("\t")).join("\n")}`);
      structuredPages.push({
        pageNumber: sheetIndex + 1, width: decoded.e.c - decoded.s.c + 1, height: decoded.e.r - decoded.s.r + 1,
        elements: [{
          id: `sheet-${sheetIndex + 1}-range-${normalizedRange}`, type: "table", order: 1, text: "", rows, cells: richRows,
          source_type: "spreadsheet", sheet_name: sheetName, range: normalizedRange,
          row_from: decoded.s.r + 1, row_to: decoded.e.r + 1, column_from: decoded.s.c + 1, column_to: decoded.e.c + 1
        }]
      });
    } 
    
    const raw = pages.join("\n\f\n"); 
    const blocks = pages.map((text, index) => ({ 
      content: normalizeExtractedText(text), 
      source_location: `sheet:${structuredPages[index]?.elements[0]?.sheet_name}`,
      source_type: "spreadsheet" as const,
      sheet_name: structuredPages[index]?.elements[0]?.sheet_name,
      range: structuredPages[index]?.elements[0]?.range
    })).filter((block) => meaningful(block.content)); 
    
    const structured_document: import("./types").StructuredDocument = {
      documentId: document.id,
      type: "structured_document",
      parserVersion: "2.0.0",
      pages: structuredPages
    };

    return { raw_text: raw, blocks, structured_document }; 
  } 
}

export class DefaultTextExtractor implements TextExtractor { constructor(private readonly pdf = new PdfTextExtractor(), private readonly docx = new DocxTextExtractor(), private readonly doc = new DocTextExtractor(), private readonly xlsx = new XlsxTextExtractor()) {} extract(document: DocumentRecord, content: Buffer) { if (document.file_type === "PDF") return this.pdf.extract(document, content); if (document.file_type === "DOCX") return this.docx.extract(document, content); if (document.file_type === "DOC") return this.doc.extract(document, content); if (document.file_type === "XLS" || document.file_type === "XLSX") return this.xlsx.extract(document, content); throw new Error(`Unsupported file type: ${document.file_type}`); } }
