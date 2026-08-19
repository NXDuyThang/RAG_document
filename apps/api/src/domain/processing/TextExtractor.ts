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

export function normalizeExtractedText(value: string): string { const printable = [...value.normalize("NFC")].filter((character) => { const code = character.charCodeAt(0); return code === 9 || code === 10 || code === 13 || code >= 32 && code !== 127; }).join(""); return printable.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim(); }
function meaningful(content: string) { return /[\p{L}\p{N}]/u.test(content); }
export class PdfTextExtractor implements TextExtractor {
  async extract(documentId: DocumentRecord, content: Buffer): Promise<ExtractedDocument> {
    const pages: string[] = [];
    const structuredPages: import("./types").StructuredPage[] = [];

    const execFileAsync = promisify(execFile);
    let camelotTables: any[] = [];
    const tempPdfPath = path.join(os.tmpdir(), `doc_${Date.now()}.pdf`);
    let pythonExecutable = "python";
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
          return { str: item.str, x, y, width, height, hasEOL: item.hasEOL };
        });

        let pageNumber = structuredPages.length + 1;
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
        let currentParagraphLines: typeof lines = [];

        const flushParagraph = () => {
          if (currentParagraphLines.length === 0) return;
          
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          const textParts: string[] = [];
          let isTable = false;
          const rows: string[][] = [];
          
          for (const line of currentParagraphLines) {
            let lineText = "";
            let lastRight = -1;
            const currentRow: string[] = [];
            let currentCell = "";
            
            for (const i of line.items) {
               const str = i.str; // Do not trim, preserve natural spaces
               
               if (str.trim()) { // Only process if it has visible characters
                 if (lastRight !== -1) {
                     const gap = i.x - lastRight;
                     // A typical space width is ~20-30% of font height.
                     // We use a dynamic threshold based on height, with a minimum of 3.5 to avoid splitting words like "Thô ng"
                     const spaceThreshold = Math.max(i.height * 0.2, 3.5);
                     
                     if (gap > 25) { 
                        lineText += " \t "; // Use a distinct separator
                        currentRow.push(currentCell.trim());
                        currentCell = "";
                        isTable = true;
                     } else if (gap > spaceThreshold) {
                        lineText += " ";
                        currentCell += " ";
                     }
                 }
                 lineText += str;
                 currentCell += str;
                 lastRight = i.x + i.width;
               } else if (str === " ") {
                 // Explicit space from PDF
                 lineText += " ";
                 currentCell += " ";
                 lastRight = i.x + i.width;
               }
               
               if (i.x < minX) minX = i.x;
               if (i.y < minY) minY = i.y;
               if (i.x + i.width > maxX) maxX = i.x + i.width;
               if (i.y + i.height > maxY) maxY = i.y + i.height;
            }
            if (currentCell) currentRow.push(currentCell.trim());
            if (lineText) {
              textParts.push(lineText.trim());
              rows.push(currentRow);
            }
          }
          const text = textParts.join("\n").trim();
          
          if (text) {
            const isHeading = text.length <= 160 && !text.includes("\n") && (/^(\d+(\.\d+)*[.)]?|[IVX]+[.)]|[A-ZĐ][.)])\s+/u.test(text) || text === text.toUpperCase());
            // Only consider it a table if it actually has multiple columns and isn't just a heading
            const finalIsTable = isTable && !isHeading && currentParagraphLines.length >= 1;
            
            elements.push({
              id: `p${pageNumber}-e${order++}`,
              type: finalIsTable ? "table" : (isHeading ? "heading" : "paragraph"),
              order: order - 1,
              text: finalIsTable ? "" : text.replace(/\s*\t\s*/g, "    "), // Use 4 spaces for visual separation of columns in non-tables
              bbox: [minX, minY, maxX, maxY],
              rows: finalIsTable ? rows : undefined
            });
          }
          currentParagraphLines = [];
        };

        const LINE_SPACING_TOLERANCE = 15;
        let lastY: number | null = null;

        for (const line of lines) {
          if (lastY !== null && Math.abs(lastY - line.y) > LINE_SPACING_TOLERANCE) {
            flushParagraph();
          }
          currentParagraphLines.push(line);
          lastY = line.y;
        }
        flushParagraph();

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
      parserVersion: "1.0.0",
      pages: structuredPages,
    };

    return { raw_text, blocks, structured_document };
  }
}
export class DocxTextExtractor implements TextExtractor { async extract(_document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> { const result = await mammoth.extractRawText({ buffer: content }); const raw = result.value; const paragraphs = raw.replace(/\r\n?/g, "\n").split(/\n{2,}/).map(normalizeExtractedText).filter(meaningful); let headingPath: string[] = []; const blocks: ExtractedBlock[] = paragraphs.map((paragraph, index) => { const heading = paragraph.length <= 160 && (/^(\d+(\.\d+)*[.)]?|[IVX]+[.)]|[A-ZĐ][.)])\s+/u.test(paragraph) || paragraph === paragraph.toUpperCase()); if (heading) headingPath = [paragraph]; return { content: paragraph, source_location: `paragraph:${index + 1}`, heading_path: [...headingPath] }; }); return { raw_text: raw, blocks }; } }
export class DocTextExtractor implements TextExtractor { async extract(_document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> { const extractor = new WordExtractor(); const extracted = await extractor.extract(content); const raw = extracted.getBody(); const paragraphs = raw.replace(/\r\n?/g, "\n").split(/\n{2,}/).map(normalizeExtractedText).filter(meaningful); let headingPath: string[] = []; const blocks: ExtractedBlock[] = paragraphs.map((paragraph: string, index: number) => { const heading = paragraph.length <= 160 && (/^(\d+(\.\d+)*[.)]?|[IVX]+[.)]|[A-ZĐ][.)])\s+/u.test(paragraph) || paragraph === paragraph.toUpperCase()); if (heading) headingPath = [paragraph]; return { content: paragraph, source_location: `paragraph:${index + 1}`, heading_path: [...headingPath] }; }); return { raw_text: raw, blocks }; } }
export class XlsxTextExtractor implements TextExtractor { async extract(_document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> { const workbook = XLSX.read(content, { type: "buffer" }); const pages: string[] = []; for (const sheetName of workbook.SheetNames) { const worksheet = workbook.Sheets[sheetName]; if (!worksheet) continue; const csv = XLSX.utils.sheet_to_csv(worksheet, { blankrows: false }); if (csv.trim()) { pages.push(`Sheet: ${sheetName}\n${csv}`); } } const raw = pages.join("\n\f\n"); const blocks = pages.map((text, index) => ({ content: normalizeExtractedText(text), page_from: index + 1, page_to: index + 1, source_location: `sheet:${workbook.SheetNames[index]}` })).filter((block) => meaningful(block.content)); return { raw_text: raw, blocks }; } }
export class DefaultTextExtractor implements TextExtractor { constructor(private readonly pdf = new PdfTextExtractor(), private readonly docx = new DocxTextExtractor(), private readonly doc = new DocTextExtractor(), private readonly xlsx = new XlsxTextExtractor()) {} extract(document: DocumentRecord, content: Buffer) { if (document.file_type === "PDF") return this.pdf.extract(document, content); if (document.file_type === "DOCX") return this.docx.extract(document, content); if (document.file_type === "DOC") return this.doc.extract(document, content); if (document.file_type === "XLSX") return this.xlsx.extract(document, content); throw new Error(`Unsupported file type: ${document.file_type}`); } }
