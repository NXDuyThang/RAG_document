import { PlainTextExtractor } from "./PlainTextExtractor";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import * as XLSX from "xlsx";
import { execFile } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import crypto from "crypto";
import type { DocumentRecord } from "../documents/types";
import { ProcessingError, type ExtractedBlock, type ExtractedDocument, type ExtractionProgress, type StructuredElement, type TextExtractor } from "./types";
import { likelyHeading, listMarker } from "./StructureDetection";
import { reconstructPdfLayout } from "./PdfLayout";
import { extractDocxParagraphFormatting } from "./SourceFormatting";
import { createPdfOcrRenderer, extractDocxImages, type ExtractedDocumentImage } from "./DocumentMedia";
import { OcrProviderError, type OcrProvider } from "../../infrastructure/ollama/OcrProvider";
import { OcrPipeline } from "./OcrPipeline";

export function inlineImagesFromHtml(value: string): Array<{ content: Buffer; mimeType: string; alt?: string }> {
  const images: Array<{ content: Buffer; mimeType: string; alt?: string }> = [];
  for (const match of value.matchAll(/<img\b([^>]*)>/giu)) {
    const attributes = match[1] ?? "";
    const source = /\bsrc=["']data:(image\/[A-Za-z0-9.+-]+);base64,([^"']+)["']/iu.exec(attributes);
    if (!source) continue;
    const alt = /\balt=["']([^"']*)["']/iu.exec(attributes)?.[1];
    try {
      const content = Buffer.from(source[2]!.replace(/\s+/gu, ""), "base64");
      if (content.length) images.push({ content, mimeType: source[1]!.toLowerCase(), ...(alt ? { alt } : {}) });
    } catch {
      // Invalid image data is ignored; it is never emitted into structured content.
    }
  }
  return images;
}

function spreadsheetCellStyle(cell: any): import("@document-rag/contracts").StructuredElementStyleDto | undefined {
  const source = cell?.s;
  if (!source || typeof source !== "object") return undefined;
  const horizontal = source.alignment?.horizontal;
  const alignment = horizontal === "center" || horizontal === "right" || horizontal === "left" || horizontal === "justify" ? horizontal : undefined;
  const fontSize = Number(source.font?.sz);
  const style = {
    ...(typeof source.font?.bold === "boolean" ? { bold: source.font.bold } : {}),
    ...(typeof source.font?.italic === "boolean" ? { italic: source.font.italic } : {}),
    ...(source.font?.underline !== undefined ? { underline: Boolean(source.font.underline) } : {}),
    ...(alignment ? { alignment } : {}),
    ...(Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 72 ? { fontSize: Math.round(fontSize) } : {}),
  };
  return Object.keys(style).length ? style : undefined;
}

export function normalizeExtractedText(value: string): string { const printable = [...value.normalize("NFC")].filter((character) => { const code = character.charCodeAt(0); return code === 9 || code === 10 || code === 13 || code >= 32 && code !== 127; }).join(""); return printable.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim(); }
function meaningful(content: string) { return /[\p{L}\p{N}]/u.test(content); }
function structuredTextFromHtml(value: string): string {
  const withLineBreaks = value
    .replace(/<br\s*\/?>/giu, "\n")
    .replace(/<\/(?:p|div|li)>/giu, "\n")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&nbsp;|&#160;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'");
  return normalizeExtractedText(withLineBreaks).split("\n").map((line) => line.trim()).filter(Boolean).join("\n");
}
export class PdfTextExtractor implements TextExtractor {
  constructor(private readonly ocr?: OcrProvider, private readonly ocrConfig: { maxPages: number; minTextCharacters: number; prefetchPages?: number } = { maxPages: 20, minTextCharacters: 40 }, private readonly tableTimeoutMs = 60000, private readonly log: (event: Record<string, unknown>) => void = () => undefined) {}
  async extract(documentId: DocumentRecord, content: Buffer, onProgress?: ExtractionProgress): Promise<ExtractedDocument> {
    const pages: string[] = [];
    const structuredPages: import("./types").StructuredPage[] = [];
    const ocrPipeline = this.ocr ? new OcrPipeline(this.ocr, this.ocrConfig.prefetchPages ?? 2) : undefined;
    const ocrRenderer = this.ocr ? createPdfOcrRenderer(content) : undefined;
    let completedPages = 0;

    const execFileAsync = promisify(execFile);
    let camelotTables: any[] = [];
    const tempPdfPath = path.join(os.tmpdir(), `doc_${crypto.randomUUID()}.pdf`);
    const pythonExecutable = "python";
    let scriptPath = path.join(__dirname, "../../scripts/extract_tables.py");
    if (!fs.existsSync(scriptPath)) {
        scriptPath = path.join(process.cwd(), "apps/api/src/scripts/extract_tables.py");
    }

    // Start table discovery while PDF.js opens the file and reads the first page.
    // Join before consuming any table boxes so extraction/reading order stays intact.
    const tableStartedAt = Date.now();
    let tableStatus = "fallback";
    const tablesReady = (async () => { try {
      await fs.promises.writeFile(tempPdfPath, content);
      const { stdout } = await execFileAsync(pythonExecutable, [scriptPath, tempPdfPath], { maxBuffer: 50 * 1024 * 1024, timeout: this.tableTimeoutMs, windowsHide: true });
      const jsonString = stdout.split('\n').map(l => l.trim()).filter(l => l.startsWith('{')).pop() || "{}";
      const parsed = JSON.parse(jsonString);
      if (parsed.success) {
        camelotTables = parsed.tables;
        tableStatus = "completed";
      }
    } catch {
      console.warn("Camelot unavailable or timed out; using PDF layout extraction.");
    } finally {
      await fs.promises.unlink(tempPdfPath).catch(() => undefined);
      this.log({ event: "document_pdf_tables_timing", document_id: documentId.id, duration_ms: Date.now() - tableStartedAt, status: tableStatus, table_count: camelotTables.length });
    } })();

    try { await pdfParse(content, {
      pagerender: async (pageData: any) => {
        const page = await pageData.getTextContent();
        // pdf-parse currently bundles the legacy pdf.js API whose getViewport
        // accepts a numeric scale. Passing the newer options object produces
        // NaN dimensions (serialized as null) and breaks alignment detection.
        const viewport = pageData.getViewport(1.0);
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
        await tablesReady;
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

        const elements: import("./types").StructuredElement[] = [];
        let order = 1;
        const fontSizes = validTextItems.map((item: any) => Number(item.height) || 0).filter(Boolean).sort((a: number, b: number) => a - b);
        const medianFontSize = fontSizes[Math.floor(fontSizes.length / 2)] || 10;
        const normalizedLines = reconstructPdfLayout(validTextItems, viewport.width, pageNumber).map((line) => ({
          ...line,
          text: normalizeExtractedText(line.text),
          minX: line.bbox[0], minY: line.bbox[1], maxX: line.bbox[2], maxY: line.bbox[3],
        })).filter((line) => meaningful(line.text));
        const pdfStyle = (line: typeof normalizedLines[number], index: number) => {
          const previous = normalizedLines.slice(0, index).reverse().find((candidate) => candidate.regionId === line.regionId && candidate.columnIndex === line.columnIndex);
          const gap = previous ? previous.bbox[1] - line.bbox[3] : 0;
          const regionLeft = Math.min(...normalizedLines.filter((candidate) => candidate.regionId === line.regionId).map((candidate) => candidate.bbox[0]));
          const indentLeft = Math.max(0, line.bbox[0] - regionLeft);
          return {
            bold: line.bold, italic: line.italic, fontSize: Math.round(line.fontSize), alignment: line.alignment,
            ...(gap > 0 && gap <= 72 ? { spaceBefore: Math.round(gap * 10) / 10 } : {}),
            ...(indentLeft >= 1 && indentLeft <= 288 ? { indentLeft: Math.round(indentLeft * 10) / 10 } : {}),
          };
        };
        let paragraph: typeof normalizedLines = [];
        let tableLines: typeof normalizedLines = [];
        const emitParagraph = () => {
          if (!paragraph.length) return;
          for (const line of paragraph) {
            const lineIndex = normalizedLines.indexOf(line);
            elements.push({
              id: `p${pageNumber}-e${order}`,
              type: "paragraph",
              order: order++,
              text: line.text,
              bbox: [line.minX, line.minY, line.maxX, line.maxY],
              line_id: line.lineId,
              source_line_ids: [line.lineId],
              source_bboxes: [[line.minX, line.minY, line.maxX, line.maxY]],
              region_id: line.regionId,
              column_index: line.columnIndex,
              source_type: "document",
              style: pdfStyle(line, lineIndex), runs: line.runs,
            });
          }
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
            const inferredHeadingLevel = heading && /^(?:\d+(?:\.\d+)*|[a-zA-ZđĐ])(?:[.)]|[-–—])\s+/u.test(line.text)
              ? undefined
              : heading?.level;
            elements.push({
              id: `p${pageNumber}-e${order}`, type: heading ? "heading" : "list", order: order++, text: line.text,
              bbox: [line.minX, line.minY, line.maxX, line.maxY], source_type: "document",
              line_id: line.lineId, source_line_ids: [line.lineId], source_bboxes: [[line.minX, line.minY, line.maxX, line.maxY]],
              region_id: line.regionId, column_index: line.columnIndex,
              style: pdfStyle(line, index), runs: line.runs,
              ...(heading ? { ...(inferredHeadingLevel ? { heading_level: inferredHeadingLevel } : {}), heading_number: heading.number, heading_title: heading.title } : { list_level: 1, list_marker: marker })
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
           const tableElement: import("./types").StructuredElement = {
              id: `p${pageNumber}-camelot-${t.index}`,
              type: "table",
              order: 0,
              text: "",
              bbox: [tx0, ty0, tx1, ty1],
              rows: t.data
           };
           const insertionIndex = elements.findIndex((element) => element.bbox !== undefined && element.bbox[3] < ty1);
           elements.splice(insertionIndex < 0 ? elements.length : insertionIndex, 0, tableElement);
        }

        const visibleCharacters = elements.map((element) => element.text ?? "").join("").replace(/\s/gu, "").length;
        // Reserve the source position before async inference can finish out of order.
        structuredPages.push({
          pageNumber,
          width: viewport.width,
          height: viewport.height,
          elements,
        });
        const finishPage = async () => {
          elements.forEach((element, index) => element.order = index + 1);
          pages[pageNumber - 1] = elements.map(e => e.type === "table" && e.rows ? e.rows.map(r => r.join(" | ")).join("\n") : e.text).join("\n\n");
          await onProgress?.(++completedPages);
        };
        if (ocrPipeline && pageNumber <= this.ocrConfig.maxPages && visibleCharacters < this.ocrConfig.minTextCharacters) {
          await ocrPipeline.submit(async () => ({ ...await ocrRenderer!.renderPage(pageNumber), source: `pdf-page:${pageNumber}` }), async (text) => {
            elements.push({
              id: `p${pageNumber}-ocr-image`, type: "image", order: 0, text: normalizeExtractedText(text),
              bbox: [0, 0, viewport.width, viewport.height], source_type: "document",
              caption: `Trang scan ${pageNumber}`, media_ref: `pdf-page-${pageNumber}`,
              media_type: "image/jpeg", ocr_applied: true,
            });
            await finishPage();
          });
        } else await finishPage();
        return "";
      }
    }); } finally { try { await tablesReady; await ocrPipeline?.drain(); } finally { await ocrRenderer?.close(); } }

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
      parserVersion: "4.2.0-ocr-media",
      pages: structuredPages,
    };

    return { raw_text, blocks, structured_document };
  }
}
export class DocxTextExtractor implements TextExtractor {
  constructor(private readonly ocr?: OcrProvider, private readonly maxOcrImageBytes = 5 * 1024 * 1024) {}
  async extract(document: DocumentRecord, content: Buffer, onProgress?: ExtractionProgress): Promise<ExtractedDocument> {
    const sourceParagraphs = await extractDocxParagraphFormatting(content);
    const sourceImages = await extractDocxImages(content);
    const sourceImageByHash = new Map(sourceImages.map((image) => [crypto.createHash("sha256").update(image.content).digest("hex"), image]));
    const pendingOcr = new Map<string, { image: ExtractedDocumentImage; elements: StructuredElement[] }>();
    let sourceParagraphIndex = 0;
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
    const appendImages = (blockHtml: string) => {
      for (const htmlImage of inlineImagesFromHtml(blockHtml)) {
        const hash = crypto.createHash("sha256").update(htmlImage.content).digest("hex");
        const sourceImage = sourceImageByHash.get(hash);
        if (!sourceImage) continue;
        const element: StructuredElement = {
          id: `p1-e${order++}`, type: "image", order: order - 1, text: "",
          bbox: [0, 0, 800, 1000], source_type: "document", media_ref: sourceImage.ref,
          media_type: sourceImage.mimeType, ocr_applied: false,
          ...(htmlImage.alt ? { caption: htmlImage.alt } : {}),
        };
        elements.push(element);
        if (!this.ocr || sourceImage.content.length > this.maxOcrImageBytes) continue;
        const existing = pendingOcr.get(sourceImage.ref);
        if (existing) existing.elements.push(element);
        else pendingOcr.set(sourceImage.ref, { image: sourceImage, elements: [element] });
      }
    };
    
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
               
               const cellText = structuredTextFromHtml(processedHtml);
               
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
         appendImages(inner);
      } else {
         const text = structuredTextFromHtml(inner);
         if (!text) { appendImages(inner); continue; }
         const explicitLevel = tag.startsWith("h") ? Number(tag.slice(1)) : undefined;
         const heading = likelyHeading(text, { explicitLevel });
         const marker = tag === "block_li" ? (listMarker(text) || "-") : undefined;
         const comparableText = text.replace(/^[-+*]\s+/u, "").replace(/\s+/gu, " ").trim();
         const sourceIndex = sourceParagraphs.findIndex((candidate, index) => index >= sourceParagraphIndex && candidate.text.replace(/\s+/gu, " ").trim() === comparableText);
         const source = sourceIndex >= 0 ? sourceParagraphs[sourceIndex] : undefined;
         if (sourceIndex >= 0) sourceParagraphIndex = sourceIndex + 1;
         const candidateRuns = source?.runs ? [...(marker ? [{ text: `${marker} ` }] : []), ...source.runs] : undefined;
         const runs = candidateRuns?.map((run) => ({ ...run }));
         if (runs && runs.map((run) => run.text).join("") !== text) runs.length = 0;
         
         elements.push({
            id: `p1-e${order++}`,
            type: heading ? "heading" : (marker ? "list" : "paragraph"),
            order: order - 1,
            text,
            bbox: [0, 0, 800, 1000],
            source_type: "document",
            ...(source?.style ? { style: source.style } : {}), ...(runs?.length ? { runs } : {}),
            ...(heading ? { heading_level: heading.level, heading_number: heading.number, heading_title: heading.title } : {}),
            ...(marker ? { list_level: 1, list_marker: marker } : {})
         });
         appendImages(inner);
      }
    }

    let completedImages = 0;
    let failedImages = 0;
    const errorCodes = new Set<string>();
    let documentOcrError: OcrProviderError | undefined;
    if (this.ocr) {
      for (const { image, elements: placements } of pendingOcr.values()) {
        try {
          const text = normalizeExtractedText(await this.ocr.recognize({ content: image.content, mimeType: image.mimeType, source: image.path }));
          for (const placement of placements) {
            placement.text = text;
            placement.ocr_applied = true;
          }
        } catch (error) {
          failedImages += 1;
          errorCodes.add(error instanceof OcrProviderError ? error.code : "OCR_IMAGE_FAILED");
          if (error instanceof OcrProviderError && error.stopDocumentOcr) documentOcrError = error;
        }
        completedImages += 1;
        await onProgress?.(completedImages, pendingOcr.size);
        if (documentOcrError) break;
      }
    }

    const structured_document: import("./types").StructuredDocument = {
      documentId: document.id,
      type: "structured_document",
      parserVersion: "2.3.1-ocr-media",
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
    if (failedImages && !paragraphs.length) {
      throw new ProcessingError(
        documentOcrError?.code ?? "OCR_NO_TEXT",
        documentOcrError?.code === "OCR_RATE_LIMITED"
          ? "Dịch vụ OCR đã chạm giới hạn. Hãy thử xử lý lại sau."
          : "Không đọc được chữ từ ảnh nhúng và tài liệu không có văn bản để lập chỉ mục.",
      );
    }
    
    let headingPath: string[] = []; 
    const blocks: ExtractedBlock[] = paragraphs.map((paragraph, index) => { 
      const heading = paragraph.length <= 160 && (/^(\d+(\.\d+)*[.)]?|[IVX]+[.)]|[A-ZĐ][.)])\s+/u.test(paragraph) || paragraph === paragraph.toUpperCase()); 
      if (heading) headingPath = [paragraph]; 
      return { content: paragraph, source_location: `paragraph:${index + 1}`, heading_path: [...headingPath] }; 
    }); 

    return {
      raw_text: raw, blocks, structured_document,
      ...(failedImages ? { ocrIssues: { failedImages, skippedImages: pendingOcr.size - completedImages, errorCodes: [...errorCodes] } } : {}),
    };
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
    const workbook = XLSX.read(content, { type: "buffer", cellFormula: true, cellText: true, cellDates: true, cellStyles: true });
    const pages: string[] = []; 
    const structuredPages: import("./types").StructuredPage[] = [];
    
    for (const [sheetIndex, sheetName] of workbook.SheetNames.entries()) { 
      const worksheet = workbook.Sheets[sheetName]; 
      const reference = worksheet?.["!ref"];
      if (!worksheet || !reference) continue;
      const decoded = XLSX.utils.decode_range(reference);
      const merges = worksheet["!merges"] || [];
      let effectiveRange: XLSX.Range | undefined;
      for (let row = decoded.s.r; row <= decoded.e.r; row += 1) for (let column = decoded.s.c; column <= decoded.e.c; column += 1) {
        const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: column })];
        const hasContent = Boolean(cell?.f) || String(cell?.w ?? cell?.v ?? "").trim().length > 0;
        if (!hasContent) continue;
        const merge = merges.find((candidate) => candidate.s.r === row && candidate.s.c === column);
        const end = merge?.e ?? { r: row, c: column };
        effectiveRange = effectiveRange
          ? { s: { r: Math.min(effectiveRange.s.r, row), c: Math.min(effectiveRange.s.c, column) }, e: { r: Math.max(effectiveRange.e.r, end.r), c: Math.max(effectiveRange.e.c, end.c) } }
          : { s: { r: row, c: column }, e: { ...end } };
      }
      if (!effectiveRange) continue;
      const rows: string[][] = [];
      const richRows: NonNullable<import("./types").StructuredElement["cells"]> = [];
      for (let row = effectiveRange.s.r; row <= effectiveRange.e.r; row += 1) {
        const values: string[] = [];
        const richCells: NonNullable<import("./types").StructuredElement["cells"]>[number] = [];
        for (let column = effectiveRange.s.c; column <= effectiveRange.e.c; column += 1) {
          const address = XLSX.utils.encode_cell({ r: row, c: column });
          const cell = worksheet[address];
          const merge = merges.find((candidate) => row >= candidate.s.r && row <= candidate.e.r && column >= candidate.s.c && column <= candidate.e.c);
          const isMergeMaster = !merge || (row === merge.s.r && column === merge.s.c);
          const display = isMergeMaster ? String(cell?.w ?? cell?.v ?? "") : "";
          values.push(display);
          richCells.push({
            text: display, row: row + 1, column: column + 1, address,
            ...(cell?.f ? { formula: cell.f } : {}), ...(cell ? { value: cell.v as string | number | boolean | null } : {}),
            ...(spreadsheetCellStyle(cell) ? { style: spreadsheetCellStyle(cell) } : {}),
            ...(merge && row === merge.s.r && column === merge.s.c ? { rowspan: merge.e.r - merge.s.r + 1, colspan: merge.e.c - merge.s.c + 1 } : {}),
            ...(row === effectiveRange.s.r ? { is_header: true } : {})
          });
        }
        if (values.some(meaningful)) { rows.push(values); richRows.push(richCells); }
      }
      if (!rows.length) continue;
      const normalizedRange = XLSX.utils.encode_range(effectiveRange);
      pages.push(`Sheet: ${sheetName}\n${rows.map(row => row.join("\t")).join("\n")}`);
      structuredPages.push({
        pageNumber: sheetIndex + 1, width: effectiveRange.e.c - effectiveRange.s.c + 1, height: effectiveRange.e.r - effectiveRange.s.r + 1,
        elements: [{
          id: `sheet-${sheetIndex + 1}-range-${normalizedRange}`, type: "table", order: 1, text: "", rows, cells: richRows,
          source_type: "spreadsheet", sheet_name: sheetName, range: normalizedRange,
          row_from: effectiveRange.s.r + 1, row_to: effectiveRange.e.r + 1, column_from: effectiveRange.s.c + 1, column_to: effectiveRange.e.c + 1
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
      parserVersion: "2.0.1-used-range",
      pages: structuredPages
    };

    return { raw_text: raw, blocks, structured_document }; 
  } 
}

export class DefaultTextExtractor implements TextExtractor { constructor(private readonly pdf = new PdfTextExtractor(), private readonly docx = new DocxTextExtractor(), private readonly doc = new DocTextExtractor(), private readonly xlsx = new XlsxTextExtractor()) {} extract(document: DocumentRecord, content: Buffer, onProgress?: ExtractionProgress) { if (document.file_type === "TXT" || document.file_type === "MD") return new PlainTextExtractor().extract(document, content); if (document.file_type === "PDF") return this.pdf.extract(document, content, onProgress); if (document.file_type === "DOCX") return this.docx.extract(document, content, onProgress); if (document.file_type === "DOC") return this.doc.extract(document, content); if (document.file_type === "XLS" || document.file_type === "XLSX") return this.xlsx.extract(document, content); throw new Error(`Unsupported file type: ${document.file_type}`); } }
