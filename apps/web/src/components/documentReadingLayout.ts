import type { CSSProperties } from "react";
import type { StructuredElementDto, StructuredPageDto } from "@document-rag/contracts";
import { extractedBlockStyle, extractedSourceStyle } from "./extractedContentPresentation";
import { readingFlow } from "./documentReadingFlow";

export function buildReadingElements(pages: StructuredPageDto[], fileType?: string) {
  if (fileType === "TXT" || fileType === "MD") return pages.flatMap(page => page.elements.map(element => ({ ...element, __pageNumber: page.pageNumber, __sourceElementIds: [...new Set([element.id, ...(element.source_element_ids ?? [])])] })));
  return pages.flatMap(page => readingFlow(fileType === "PDF" ? diagramBands(page) : page));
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

// Preserve connectors by displaying the original PDF band instead of inferring edges from labels.
function diagramBands(page: StructuredPageDto): StructuredPageDto {
  const elements: StructuredElementDto[] = [];
  const shortLabel = (s: string) => s.trim() && s.length <= 48 && !s.includes("\n");
  const source = page.elements;
  for (let i = 0; i < source.length; i++) {
    const first = source[i]!;
    const box = first.bbox;
    if (!box || !page.width || !page.height) { elements.push(first); continue; }
    const group = [first];
    let labels: string[][] = [];
    if (first.type === "table" && first.rows?.length === 2 && !first.cells &&
        first.rows[0]!.length >= 3 && first.rows[1]!.length === first.rows[0]!.length - 1 &&
        first.rows.every(row => row.every(shortLabel)) && box[3] - box[1] > 48) {
      labels = first.rows;
    } else if ((first.type === "paragraph" || first.type === "heading") && shortLabel(first.text ?? "") &&
        Math.abs((box[0] + box[2]) / 2 - page.width / 2) < page.width * .05) {
      const y = source[i+1]?.bbox?.[1];
      if (y !== undefined && box[1] - y > 40 && box[1] - y < 120) {
        for (let j = i+1; j < source.length; j++) {
          const child = source[j]!;
          if (!child.bbox || Math.abs(child.bbox[1] - y) > 2 || !shortLabel(child.text ?? "") ||
              !["paragraph","heading"].includes(child.type)) break;
          group.push(child);
        }
        if (group.length >= 4 && group.at(-1)!.bbox![2] - group[1]!.bbox![0] > page.width * .5)
          labels = [[first.text!],group.slice(1).map(e => e.text!)];
      }
    }
    const bottom = group.at(-1)!.bbox![1];
    const above = source[i-1]?.bbox?.[1] ?? page.height;
    const below = source[i+group.length]?.bbox?.[3] ?? 0;
    if (!labels.length || above - box[3] < 20 || bottom - below < 20) { elements.push(first); continue; }
    elements.push({
      id: first.id, order: first.order, type: "image", media_ref: "pdf-page-" + page.pageNumber,
      text: labels.map(row => row.join(" · ")).join("\n"),
      source_element_ids: group.flatMap(e => [e.id, ...(e.source_element_ids ?? [])]),
      ...{ __crop: { width: page.width, height: page.height, top: page.height - box[3] - 16, heightBand: box[3] - bottom + 32 } },
    });
    i += group.length - 1;
  }
  return { ...page, elements };
}
