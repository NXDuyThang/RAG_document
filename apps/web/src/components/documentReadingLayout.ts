import type { CSSProperties } from "react";
import type { StructuredElementDto, StructuredPageDto } from "@document-rag/contracts";
import { extractedBlockStyle, extractedSourceStyle } from "./extractedContentPresentation";
import { readingFlow } from "./documentReadingFlow";

export function buildReadingElements(pages: StructuredPageDto[], fileType?: string) {
  if (fileType === "TXT" || fileType === "MD") return pages.flatMap(page => page.elements.map(element => ({ ...element, __pageNumber: page.pageNumber, __sourceElementIds: [...new Set([element.id, ...(element.source_element_ids ?? [])])] })));
  return pages.flatMap(readingFlow);
}

export function isLamHaiReadingDocument(code?: string | null) {
  return /^LH-(?:0[1-9]|1\d|2[0-6])$/iu.test(code?.trim() ?? "");
}

/** Adds presentation cues while leaving the original block, runs and provenance intact. */
export function lamHaiReadingEmphasis(element: Pick<StructuredElementDto, "type" | "text" | "heading_level">) {
  if (element.type === "heading") return element.heading_level === 1 ? "title" : "section";
  if (element.type !== "paragraph") return undefined;
  const text = element.text?.trim().normalize("NFC") ?? "";
  if (/^(?:ghi chú|lưu ý|chú thích|ví dụ)\s*[:：]/iu.test(text)) return "note";
  if (text.length <= 100 && /^(?:chương|phần|mục)\s+(?:\d+(?:\.\d+)*|[IVXLCDM]+)\s*(?:[.：:\-–—])\s+[^\r\n.!?]+$/iu.test(text)) return "section";
  return undefined;
}

/** Content tab only. Keep trustworthy source formatting within readable responsive bounds. */
export function documentReaderBlockStyle(element: Pick<StructuredElementDto, "type" | "heading_level" | "style" | "line_id" | "source_line_ids">): CSSProperties {
  const source = element.style;
  const style: CSSProperties = { ...extractedBlockStyle(element.type, element.heading_level), ...extractedSourceStyle(source), whiteSpace: "pre-wrap", overflowWrap: "anywhere" };
  if (element.type === "paragraph") { style.textAlign = "justify"; style.textAlignLast = "start"; style.textIndent = "1.5em"; }
  if (element.type === "list") { style.textAlign = "justify"; style.textAlignLast = "start"; }
  if (element.line_id || element.source_line_ids?.length) style.whiteSpace = "normal";
  // PDF text can contain one block per visual line. Do not add paragraph gaps to every line.
  const physicalLine = Boolean(element.line_id && element.type === "paragraph");
  const physicalList = Boolean(element.line_id && element.type === "list");
  if (physicalLine) { style.margin = "6px 0"; style.lineHeight = 1.6; style.textIndent = 0; style.paddingLeft = 0; style.paddingRight = 0; }
  if (!source) return style;
  if (element.type === "heading" && ["left", "center", "right", "justify"].includes(source.alignment ?? "")) style.textAlign = source.alignment;
  // A source's centered paragraph or PDF line is not a centered document title.
  // Keep deliberate left/right/justified Word paragraphs, never center body text.
  if (element.type === "paragraph" && !physicalLine && source.alignment === "right") style.textAlign = "right";
  if (element.type === "paragraph" && !physicalLine && source.alignment === "right") { style.textAlignLast = "auto"; style.textIndent = 0; }
  if (typeof source.fontSize === "number" && Number.isFinite(source.fontSize) && source.fontSize >= 7 && source.fontSize <= 36) {
    style.fontSize = `clamp(1rem, ${Number((source.fontSize / 12).toFixed(3))}rem, ${element.type === "heading" ? "2rem" : "1.5rem"})`;
  }
  // PDF geometry describes each original line, not padding for a reflowed page.
  if (physicalLine || physicalList) return style;
  if (typeof source.lineSpacing === "number" && Number.isFinite(source.lineSpacing)) style.lineHeight = Math.max(1.5, Math.min(1.9, source.lineSpacing));
  for (const [field, css] of [["spaceBefore", "marginTop"], ["spaceAfter", "marginBottom"]] as const) {
    const value = source[field];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) style[css] = `${Math.min(24, value)}pt`;
  }
  for (const [field, css] of [["indentLeft", "paddingLeft"], ["indentRight", "paddingRight"]] as const) {
    const value = source[field];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) style[css] = `min(${Math.min(48, value)}pt, 8%)`;
  }
  const indent = source.firstLineIndent;
  if (typeof indent === "number" && Number.isFinite(indent) && indent >= 0) style.textIndent = `min(${Math.min(36, indent)}pt, 8%)`;
  // Preserve hanging lists without letting negative indentation escape the paper on mobile.
  if (typeof indent === "number" && Number.isFinite(indent) && indent < 0) {
    style.paddingLeft = `min(${Math.min(36, -indent)}pt, 8%)`;
    style.textIndent = `max(${-Math.min(36, -indent)}pt, -8%)`;
  }
  return style;
}
