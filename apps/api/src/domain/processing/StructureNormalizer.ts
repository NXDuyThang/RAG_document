import type { StructuredDocument, StructuredElement } from "./types";
import { headingMatch, listMarker, normalizeLeadingListMarker } from "./StructureDetection";

const terminalSentence = /[.!?…](?:\)|\]|\}|["'”’])*$/u;
const startsLowercase = /^\s*(?:\[|\(|["'“‘])*\p{Ll}/u;

function textOf(element: StructuredElement): string {
  return normalizeLeadingListMarker((element.text ?? "").normalize("NFC").replace(/\s+/gu, " ").trim());
}

function physicalIds(element: StructuredElement): string[] {
  return [...new Set([...(element.source_element_ids ?? []), element.id])];
}

function compatibleLayout(previous: StructuredElement, next: StructuredElement): boolean {
  if (!previous.bbox || !next.bbox) return false;
  if (previous.region_id && next.region_id && previous.region_id !== next.region_id) return false;
  if (previous.column_index !== undefined && next.column_index !== undefined && previous.column_index !== next.column_index) return false;
  const previousFont = previous.style?.fontSize ?? Math.max(1, previous.bbox[3] - previous.bbox[1]);
  const nextFont = next.style?.fontSize ?? Math.max(1, next.bbox[3] - next.bbox[1]);
  const fontRatio = Math.max(previousFont, nextFont) / Math.max(1, Math.min(previousFont, nextFont));
  const verticalGap = previous.bbox[1] - next.bbox[3];
  const indentation = Math.abs(previous.bbox[0] - next.bbox[0]);
  const hangingListIndent = previous.type === "list"
    && next.bbox[0] < previous.bbox[0]
    && previous.bbox[0] - next.bbox[0] <= Math.max(previousFont, nextFont) * 4.5;
  const sameStyle = previous.style?.bold === next.style?.bold && previous.style?.italic === next.style?.italic;
  return fontRatio <= 1.18 && verticalGap >= -Math.max(previousFont, nextFont) * 0.25
    && verticalGap <= Math.max(previousFont, nextFont) * 1.35
    && (indentation <= Math.max(previousFont, nextFont) * 2.5 || hangingListIndent)
    && sameStyle;
}

function isContinuation(previous: StructuredElement, next: StructuredElement): boolean {
  if (!((previous.type === "paragraph" || previous.type === "list") && next.type === "paragraph")) return false;
  const previousText = textOf(previous);
  const nextText = textOf(next);
  if (!previousText || !nextText || terminalSentence.test(previousText)) return false;
  if (listMarker(nextText) || headingMatch(nextText, next.heading_level)) return false;
  if (previous.bbox && next.bbox) {
    const fontSize = Math.max(previous.style?.fontSize ?? 0, next.style?.fontSize ?? 0, previous.bbox[3] - previous.bbox[1], next.bbox[3] - next.bbox[1], 1);
    const previousFilledColumn = previous.bbox[2] >= next.bbox[2] - fontSize * 1.5;
    const clauseDashContinuation = /\s[-‐‑–—]$/u.test(previousText);
    return compatibleLayout(previous, next) && (startsLowercase.test(nextText) || clauseDashContinuation || (previous.type === "list" && previousFilledColumn));
  }
  return startsLowercase.test(nextText);
}

function unionBbox(previous: StructuredElement, next: StructuredElement): StructuredElement["bbox"] {
  if (!previous.bbox) return next.bbox;
  if (!next.bbox) return previous.bbox;
  return [
    Math.min(previous.bbox[0], next.bbox[0]),
    Math.min(previous.bbox[1], next.bbox[1]),
    Math.max(previous.bbox[2], next.bbox[2]),
    Math.max(previous.bbox[3], next.bbox[3]),
  ];
}

function mergeContinuation(previous: StructuredElement, next: StructuredElement): StructuredElement {
  const left = textOf(previous);
  const right = textOf(next);
  // A hyphen attached to the preceding word denotes a word split across
  // physical lines ("quốc-" + "gia"). A spaced dash is punctuation between
  // clauses and must retain a following space ("vế một -" + "vế hai").
  // A leading list marker is unaffected because it is part of `left`, not its
  // line-ending join boundary.
  const joinsSplitWord = /[\p{L}\p{N}][-‐‑]$/u.test(left) && !/\s[-‐‑]$/u.test(left);
  const joiner = joinsSplitWord ? "" : " ";
  const leftRuns = previous.runs?.map((run) => ({ ...run })) ?? [];
  const rightRuns = next.runs?.map((run) => ({ ...run })) ?? [];
  const mergedRuns = leftRuns.length && rightRuns.length ? [...leftRuns, ...rightRuns] : undefined;
  if (mergedRuns && joiner) mergedRuns[leftRuns.length - 1]!.text += joiner;
  return {
    ...previous,
    text: `${left}${joiner}${right}`,
    bbox: unionBbox(previous, next),
    source_bboxes: [...(previous.source_bboxes ?? (previous.bbox ? [previous.bbox] : [])), ...(next.source_bboxes ?? (next.bbox ? [next.bbox] : []))],
    source_line_ids: [...new Set([...(previous.source_line_ids ?? (previous.line_id ? [previous.line_id] : [])), ...(next.source_line_ids ?? (next.line_id ? [next.line_id] : []))])],
    source_element_ids: [...new Set([...physicalIds(previous), ...physicalIds(next)])],
    normalization_status: "normalized",
    ...(mergedRuns ? { runs: mergedRuns } : { runs: undefined }),
  };
}

/** Reconstructs logical text elements from ordered physical extractor blocks. */
export class StructureNormalizer {
  normalize(document: StructuredDocument): StructuredDocument {
    return {
      ...document,
      parserVersion: `${document.parserVersion}+structure-4`,
      pages: document.pages.map((page) => {
        const logical: StructuredElement[] = [];
        for (const physical of [...page.elements].sort((left, right) => left.order - right.order)) {
          const normalized = physical.text === undefined ? physical : { ...physical, text: textOf(physical) };
          const previous = logical.at(-1);
          if (previous && isContinuation(previous, normalized)) logical[logical.length - 1] = mergeContinuation(previous, normalized);
          else logical.push(normalized);
        }
        return { ...page, elements: logical.map((element, index) => ({ ...element, order: index + 1 })) };
      }),
    };
  }
}
