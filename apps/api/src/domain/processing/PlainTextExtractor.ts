import type { DocumentRecord } from "../documents/types";
import { ProcessingError, type ExtractedDocument, type StructuredElement } from "./types";

/** Text formats are data, never HTML, scripts or Markdown-generated links. */
export function decodePlainText(content: Buffer): string {
  if (content.subarray(0, 5).toString("ascii") === "%PDF-") throw new Error("PDF content is not a text document");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(content).replace(/\r\n?/gu, "\n");
  // These control bytes distinguish binary/UTF-16 uploads from supported UTF-8 text.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text)) throw new Error("Binary content is not supported");
  return text;
}

export class PlainTextExtractor {
  async extract(document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> {
    let text: string;
    try { text = decodePlainText(content); } catch { throw new ProcessingError("INVALID_TEXT_ENCODING", "Tệp văn bản phải là UTF-8 và không chứa dữ liệu nhị phân"); }
    if (!text.trim()) throw new ProcessingError("EMPTY_TEXT", "Tệp không có nội dung văn bản");
    const elements: StructuredElement[] = text.split(/\n[\t ]*\n+/u).filter(p => p.trim()).map((paragraph, order) => {
      const heading = document.file_type === "MD" ? /^(#{1,6})[\t ]+([^\n]+)$/u.exec(paragraph.trim()) : null;
      return { id: `p1-e${order}`, order, type: heading ? "heading" : "paragraph", text: heading ? heading[2]! : paragraph, ...(heading ? { heading_level: heading[1]!.length } : {}), source_type: "document" };
    });
    return { raw_text: text, structured_document: { documentId: document.id, type: "structured_document", parserVersion: "plain-text-v1", pages: [{ pageNumber: 1, width: 800, height: 1000, elements }] }, blocks: elements.map(element => ({ content: element.text!, page_from: 1, page_to: 1, element_ids: [element.id], content_type: element.type, source_type: "document" })) };
  }
}
