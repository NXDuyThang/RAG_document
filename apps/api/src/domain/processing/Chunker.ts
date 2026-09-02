import crypto from "crypto";
import type { ChunkContentType, ExtractedBlock } from "./types";

export interface ChunkDraft extends ExtractedBlock { chunk_index: number; content_hash: string; token_count: number; word_count: number }

interface NormalizedBlock extends ExtractedBlock { content: string }

const words = (value: string) => value.split(/\s+/u).filter(Boolean);
const wordCount = (value: string) => words(value).length;
const meaningful = (value: string) => /[\p{L}\p{N}]/u.test(value);
const listItem = (value: string) => /^(?:[-*•]|\d+[.)]|[IVX]+[.)])\s/u.test(value);

export function sectionMetadata(heading: string): { section_number?: string; section_title?: string } {
  const normalized = heading.normalize("NFC").trim();
  const match = /^(?:(?:Mục|Điều|Phần|Chương)\s+)?((?:\d+(?:\.\d+)*|[IVXLCDM]+))[.)]?\s*(?:[-–—:]\s*)?(.*)$/iu.exec(normalized);
  if (!match) return normalized ? { section_title: normalized } : {};
  const title = match[2]?.trim();
  return { section_number: match[1], ...(title ? { section_title: title } : {}) };
}

function normalizeBlock(block: ExtractedBlock): NormalizedBlock | null {
  const content = block.content.normalize("NFC").trim();
  return meaningful(content) ? { ...block, content } : null;
}

function mergeBlocks(blocks: readonly NormalizedBlock[]): Omit<ChunkDraft, "chunk_index" | "content_hash" | "token_count" | "word_count"> {
  const content = blocks.map((block) => block.content).join("\n\n");
  const pageFrom = blocks.map((block) => block.page_from).filter((page): page is number => page !== undefined);
  const pageTo = blocks.map((block) => block.page_to).filter((page): page is number => page !== undefined);
  const locations = [...new Set(blocks.map((block) => block.source_location).filter((location): location is string => Boolean(location)))];
  const elementIds = [...new Set(blocks.flatMap((block) => block.element_ids ?? []))];
  const sourceRowIds = [...new Set(blocks.flatMap((block) => block.source_row_ids ?? []))];
  const elementTypes = [...new Set(blocks.map((block) => block.content_type).filter((type): type is ChunkContentType => Boolean(type)))];
  const headingPath = [...blocks].reverse().find((block) => block.heading_path?.length)?.heading_path;
  const section = headingPath?.length ? sectionMetadata(headingPath.at(-1)!) : {};
  const first = blocks[0]!;
  const rowFrom = blocks.map(block => block.row_from).filter((value): value is number => value !== undefined);
  const rowTo = blocks.map(block => block.row_to).filter((value): value is number => value !== undefined);

  return {
    content,
    ...(pageFrom.length ? { page_from: Math.min(...pageFrom) } : {}),
    ...(pageTo.length ? { page_to: Math.max(...pageTo) } : {}),
    ...(locations.length ? { source_location: locations.length === 1 ? locations[0] : `${locations[0]}..${locations.at(-1)}` } : {}),
    ...(headingPath ? { heading_path: [...headingPath] } : {}),
    ...section,
    ...(elementIds.length ? { element_ids: elementIds } : {}),
    ...(first.table_id ? { table_id: first.table_id } : {}),
    ...(sourceRowIds.length ? { source_row_ids: sourceRowIds } : {}),
    ...(elementTypes.length ? { content_type: elementTypes.length === 1 ? elementTypes[0] : "mixed" as const } : {})
    ,...(first.source_type ? { source_type: first.source_type } : {}), ...(first.sheet_name ? { sheet_name: first.sheet_name } : {}),
    ...(first.range ? { range: first.range } : {}), ...(rowFrom.length ? { row_from: Math.min(...rowFrom) } : {}), ...(rowTo.length ? { row_to: Math.max(...rowTo) } : {}),
    ...(first.column_from ? { column_from: first.column_from } : {}), ...(first.column_to ? { column_to: first.column_to } : {})
  };
}

function fixedWindows(block: NormalizedBlock, maxWords: number, overlapWords: number): NormalizedBlock[] {
  const tokens = words(block.content);
  if (tokens.length <= maxWords) return [block];
  const result: NormalizedBlock[] = [];
  const step = Math.max(1, maxWords - overlapWords);
  for (let offset = 0; offset < tokens.length; offset += step) {
    const content = tokens.slice(offset, offset + maxWords).join(" ");
    if (content) result.push({ ...block, content });
    if (offset + maxWords >= tokens.length) break;
  }
  return result;
}

function tableWindows(block: NormalizedBlock, maxWords: number): NormalizedBlock[] {
  if (wordCount(block.content) <= maxWords) return [block];
  const lines = block.content.split(/\n+/u).map((line) => line.trim()).filter(Boolean);
  if (lines.length <= 1) return fixedWindows(block, maxWords, 0);
  const prefixLines: string[] = [];
  while (lines.length && /^(?:Sheet:|Bảng(?: dữ liệu)?:)/u.test(lines[0]!)) prefixLines.push(lines.shift()!);
  const prefix = prefixLines.join("\n") || undefined;
  const prefixWords = prefix ? wordCount(prefix) : 0;
  const result: NormalizedBlock[] = [];
  let current = prefix ? [prefix] : [];
  let currentWords = prefixWords;
  const emit = () => {
    if (current.length > (prefix ? 1 : 0)) {
      const rowNumbers = current.map(line => /^Dòng (\d+):/u.exec(line)?.[1]).filter((value): value is string => Boolean(value)).map(Number);
      result.push({ ...block, content: current.join("\n"), ...(rowNumbers.length ? { row_from: Math.min(...rowNumbers), row_to: Math.max(...rowNumbers) } : {}) });
    }
    current = prefix ? [prefix] : [];
    currentWords = prefixWords;
  };
  for (const line of lines) {
    // A table row is an atomic semantic unit. It may exceed the configured
    // target, but splitting it would separate a value from its header/context.
    const rowParts = [{ ...block, content: line }];
    for (const rowPart of rowParts) {
      const size = wordCount(rowPart.content);
      if (currentWords + size > maxWords) emit();
      current.push(rowPart.content);
      currentWords += size;
    }
  }
  emit();
  return result.length ? result : fixedWindows(block, maxWords, 0);
}

function overlapTail(blocks: readonly NormalizedBlock[], overlapWords: number): NormalizedBlock[] {
  if (overlapWords <= 0) return [];
  const result: NormalizedBlock[] = [];
  let count = 0;
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const block = blocks[index]!;
    const size = wordCount(block.content);
    if (size > overlapWords || count + size > overlapWords) break;
    result.unshift(block);
    count += size;
  }
  return result;
}

function groupSections(blocks: readonly NormalizedBlock[]): NormalizedBlock[][] {
  const sections: NormalizedBlock[][] = [];
  let current: NormalizedBlock[] = [];
  let currentIsList = false;
  const flush = () => { if (current.length) sections.push(current); current = []; };

  for (const block of blocks) {
    if (block.content_type === "table" || block.content_type === "table_row") {
      flush();
      sections.push([block]);
      currentIsList = false;
      continue;
    }
    if (block.content_type === "heading") {
      if (current.length && current.every((item) => item.content_type === "heading")) current.push(block);
      else { flush(); current = [block]; }
      currentIsList = false;
      continue;
    }
    const isList = block.content_type === "list" || listItem(block.content);
    const onlyHeading = current.length > 0 && current.every((item) => item.content_type === "heading");
    if (isList !== currentIsList && current.length && !onlyHeading) flush();
    current.push(block);
    currentIsList = isList;
  }
  flush();
  return sections;
}

export function chunkBlocks(blocks: ExtractedBlock[], maxTokens: number, overlapTokens: number): ChunkDraft[] {
  const maxWords = Math.max(1, maxTokens);
  const overlapWords = Math.max(0, Math.min(overlapTokens, maxWords - 1));
  const normalized = blocks.map(normalizeBlock).filter((block): block is NormalizedBlock => block !== null);
  const drafts: Array<Omit<ChunkDraft, "chunk_index" | "content_hash" | "token_count" | "word_count">> = [];

  const emit = (items: readonly NormalizedBlock[]) => {
    if (items.length) drafts.push(mergeBlocks(items));
  };

  for (const section of groupSections(normalized)) {
    if (section[0]?.content_type === "table_row") {
      emit([section[0]]);
      continue;
    }
    if (section[0]?.content_type === "table") {
      for (const part of tableWindows(section[0], maxWords)) emit([part]);
      continue;
    }

    const sectionHeadings = section.filter((item, index) => index === 0 || section.slice(0, index).every((candidate) => candidate.content_type === "heading")).filter((item) => item.content_type === "heading");
    const headingWords = sectionHeadings.reduce((sum, heading) => sum + wordCount(heading.content), 0);
    let pending: NormalizedBlock[] = [];
    let pendingWords = 0;
    const expanded = section.flatMap((item, index) => {
      const limit = index >= sectionHeadings.length && sectionHeadings.length ? Math.max(1, maxWords - headingWords) : maxWords;
      return fixedWindows(item, limit, Math.min(overlapWords, Math.max(0, limit - 1)));
    });
    for (const block of expanded) {
      const size = wordCount(block.content);
      if (pending.length && pendingWords + size > maxWords) {
        emit(pending);
        pending = overlapTail(pending, overlapWords);
        pendingWords = pending.reduce((sum, item) => sum + wordCount(item.content), 0);
        if (!pending.length && sectionHeadings.length && !sectionHeadings.includes(block) && headingWords + size <= maxWords) {
          pending = [...sectionHeadings];
          pendingWords = headingWords;
        }
      }
      if (pending.length && pendingWords + size > maxWords) {
        emit(pending);
        pending = [];
        pendingWords = 0;
      }
      pending.push(block);
      pendingWords += size;
    }
    emit(pending);
  }

  return drafts.map((draft, chunk_index) => ({
    ...draft,
    chunk_index,
    content_hash: crypto.createHash("sha256").update(draft.content).digest("hex"),
    token_count: wordCount(draft.content),
    word_count: wordCount(draft.content)
  }));
}
