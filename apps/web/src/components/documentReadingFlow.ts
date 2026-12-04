import type { CSSProperties } from "react";
import type { StructuredElementDto, StructuredPageDto } from "@document-rag/contracts";

export type ReadingElement = StructuredElementDto & { __pageNumber: number; __sourceElementIds: string[]; __readingStyle?: CSSProperties };
const box = (e: StructuredElementDto) => e.bbox?.every(Number.isFinite) && e.bbox[2] > e.bbox[0] && e.bbox[3] > e.bbox[1] ? e.bbox : undefined;
const size = (e: StructuredElementDto) => e.style?.fontSize && Number.isFinite(e.style.fontSize) ? e.style.fontSize : 12;
const quantile = (values: number[], fraction: number) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * fraction)]!;

/** Unwrap single source line breaks inside prose, keeping real block boundaries. */
function unwrapParagraph(element: StructuredElementDto): StructuredElementDto {
  const text = element.text;
  if (element.type !== "paragraph" || !text || element.source_type === "spreadsheet" || element.style?.alignment === "right") return element;
  const edits: Array<{ start: number; end: number }> = [];
  for (const match of text.matchAll(/[\t ]*(?:\r\n|\r|\n)[\t ]*/gu)) {
    const start = match.index!, end = start + match[0].length;
    let previous = start - 1;
    while (previous >= 0 && /[\t ]/u.test(text[previous]!)) previous -= 1;
    const after = text.slice(end);
    // Blank lines, list entries and label/value or signature blocks carry meaning.
    if (previous < 0 || !after || /[\r\n:]/u.test(text[previous]!) || /^[\r\n]/u.test(after)
      || /^(?:[-*+•▪◦–—]|\(?\d+[.)]|[a-zđ][.)])\s/iu.test(after)) continue;
    edits.push({ start, end });
  }
  if (!edits.length) return element;
  let cursor = 0;
  const parts: string[] = [];
  for (const edit of edits) { parts.push(text.slice(cursor, edit.start), " "); cursor = edit.end; }
  parts.push(text.slice(cursor));
  const normalized = { ...element, text: parts.join("") };
  if (element.runs?.map(run => run.text).join("") === text) {
    let offset = 0, editIndex = 0;
    normalized.runs = element.runs.map(run => {
      const characters: string[] = [];
      for (let index = 0; index < run.text.length; index += 1, offset += 1) {
        while (edits[editIndex] && offset >= edits[editIndex]!.end) editIndex += 1;
        const edit = edits[editIndex];
        if (!edit || offset < edit.start) characters.push(run.text[index]!);
        else if (offset === edit.start) characters.push(" ");
      }
      return { ...run, text: characters.join("") };
    }).filter(run => run.text.length > 0);
  }
  return normalized;
}

export function readingHasSourcePageNumber(page: StructuredPageDto): boolean {
  return page.elements.some(e => e.line_id && box(e) && box(e)![1] < page.height * .15 && /^(?:\d{1,4}|[ivxlcdm]{1,6})$/iu.test(e.text?.trim() ?? ""));
}

/** A view projection only. Source blocks and provenance remain unchanged. */
export function readingFlow(page: StructuredPageDto): ReadingElement[] {
  const source = page.elements.map((e, index) => ({
    ...((e.style?.alignment === "center" && (page.elements[index - 1]?.type === "image" || page.elements[index + 1]?.type === "image")) ? e : unwrapParagraph(e)),
    __pageNumber: page.pageNumber, __sourceElementIds: [...new Set([e.id, ...(e.source_element_ids ?? [])])]
  } as ReadingElement));
  source.forEach((element, index) => {
    if (!element.line_id && element.type === "paragraph" && element.style?.alignment === "center" && (element.text?.length ?? 0) <= 180 && (source[index - 1]?.type === "image" || source[index + 1]?.type === "image")) {
      element.__readingStyle = { textAlign: "center", textAlignLast: "auto", textIndent: 0, paddingLeft: 0, paddingRight: 0 };
    }
  });
  const wide = source.filter(e => e.line_id && box(e) && (e.text?.length ?? 0) >= 60 && box(e)![2] - box(e)![0] >= page.width * .45);
  const physical = source.filter(e => e.line_id && box(e) && e.type !== "image" && e.type !== "table");
  const measured = wide.length >= 2 ? wide : physical;
  if (measured.length < 2) return source;
  const left = quantile(measured.map(e => box(e)![0]), .1), right = quantile(measured.map(e => box(e)![2]), .9);
  const width = right - left;
  if (!(width > page.width * .4)) return source;
  for (let index = 0; index < source.length - 1; index += 1) {
    const a = source[index]!, b = source[index + 1]!, aa = box(a), bb = box(b);
    if (!a.line_id || !b.line_id || !aa || !bb || Math.abs(aa[1] - bb[1]) > size(a) * .4) continue;
    const pair = aa[0] <= bb[0] ? [a, b] : [b, a];
    const l = box(pair[0]!)!, r = box(pair[1]!)!;
    if (l[2] > r[0] || l[0] > left + width * .1 || r[0] < left + width * .45 || l[2] - l[0] > width * .6 || r[2] - r[0] > width * .6) continue;
    source[index] = pair[0]!; source[index + 1] = pair[1]!;
    pair.forEach((element, column) => { element.__readingStyle = { display: "inline-block", verticalAlign: "top", width: "50%", boxSizing: "border-box", marginLeft: 0, marginRight: 0, paddingLeft: 0, paddingRight: 0, textAlign: column ? "center" : "left", textAlignLast: "auto", textIndent: 0 }; });
    index += 1;
  }
  const result: ReadingElement[] = [];
  for (const element of source) {
    const bounds = box(element);
    if (element.line_id && bounds && element.type !== "table" && element.type !== "image") {
      // Position is stronger evidence than a parser's inferred alignment. A
      // short block starting in the right half is not a body paragraph.
      if (!element.__readingStyle && bounds[1] < page.height * .15 && /^(?:\d{1,4}|[ivxlcdm]{1,6})$/iu.test(element.text?.trim() ?? "")) {
        element.__readingStyle = { textAlign: "center", textAlignLast: "auto", textIndent: 0, paddingLeft: 0, paddingRight: 0, marginTop: "24px" };
      } else if (!element.__readingStyle && bounds[0] >= left + width * .45 && (bounds[0] + bounds[2]) / 2 >= left + width * .68 && bounds[2] - bounds[0] < width * .65) {
        element.__readingStyle = { marginLeft: "50%", width: "50%", boxSizing: "border-box", paddingLeft: 0, paddingRight: 0, textIndent: 0, textAlign: "center", textAlignLast: "auto", marginTop: "8px", marginBottom: "8px" };
      }
    }
    const previous = result.at(-1), previousBox = previous && box(previous);
    const gap = previousBox && bounds ? previousBox[1] - bounds[3] : Infinity;
    const font = size(element);
    const joins = previous && bounds && previousBox && element.type === "paragraph" && previous.type === "paragraph"
      && element.line_id && (previous.line_id || previous.source_line_ids?.length) && !element.__readingStyle?.textAlign && !previous.__readingStyle?.textAlign
      && Math.abs(size(previous) - font) < 1 && previous.style?.bold === element.style?.bold && previous.style?.italic === element.style?.italic
      && gap >= -font * .2 && gap <= font * .9
      && bounds[0] <= left + font * .7 && previousBox[0] <= left + font * 2.6
      && previousBox[2] >= right - font * 2.5 && !/[.!?:;]$/u.test(previous.text?.trim() ?? "");
    if (joins) {
      const runs = (e: StructuredElementDto) => e.runs?.map(r => r.text).join("") === e.text ? e.runs! : [{ text: e.text ?? "", bold: e.style?.bold, italic: e.style?.italic, underline: e.style?.underline }];
      previous.runs = [...runs(previous), { text: " " }, ...runs(element)];
      previous.text = `${previous.text?.trimEnd() ?? ""} ${element.text?.trimStart() ?? ""}`;
      previous.__sourceElementIds = [...new Set([...previous.__sourceElementIds, ...element.__sourceElementIds])];
      previous.source_line_ids = [...new Set([...(previous.source_line_ids ?? (previous.line_id ? [previous.line_id] : [])), ...(element.source_line_ids ?? [element.line_id!])])];
      previous.source_bboxes = [...(previous.source_bboxes ?? [previousBox]), ...(element.source_bboxes ?? [bounds])];
      previous.bbox = [Math.min(previousBox[0], bounds[0]), Math.min(previousBox[1], bounds[1]), Math.max(previousBox[2], bounds[2]), Math.max(previousBox[3], bounds[3])];
      previous.line_id = undefined;
      previous.style = { ...previous.style, alignment: "justify", indentLeft: 0, indentRight: 0, firstLineIndent: 0, spaceBefore: 0, spaceAfter: 8 };
    } else {
      if (bounds && previousBox && element.line_id && !element.__readingStyle?.textAlign && gap > font * 1.2 && gap < page.height * .5) element.__readingStyle = { ...element.__readingStyle, marginTop: `${Math.min(96, Math.round(gap * 1.33))}px` };
      result.push(element);
    }
  }
  return result;
}
