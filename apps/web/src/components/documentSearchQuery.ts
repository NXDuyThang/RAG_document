export type DocumentKeywordMatch = "RELATIVE" | "EXACT";

export function documentHighlightQuery(query: string, match: DocumentKeywordMatch): string {
  const normalized = query.normalize("NFC").replace(/\s+/gu, " ").trim().replace(/^"|"$/gu, "").trim();
  return match === "EXACT" && normalized ? `"${normalized}"` : normalized;
}

export interface DocumentSearchSource {
  elementIds: string[];
  pageNumber: number | null;
  sectionName: string | null;
  text: string;
}

export interface DocumentSearchResult extends DocumentSearchSource {
  excerpt: string;
}

interface SearchableElement {
  id: string;
  order?: number;
  type: string;
  text?: string;
  rows?: string[][];
  cells?: Array<Array<{ text: string }>>;
  normalized_rows?: Array<{ raw_cells: string[] }>;
  source_element_ids?: string[];
  heading_number?: string;
  heading_title?: string;
}

interface SearchableDocument {
  pages?: Array<{ pageNumber: number; elements: SearchableElement[] }>;
}

export function buildDocumentSearchSources(document: SearchableDocument | null | undefined, rawText: string): DocumentSearchSource[] {
  if (!document?.pages?.length) {
    return rawText.split(/\n\s*\n/gu).map((text) => text.replace(/\s+/gu, " ").trim()).filter(Boolean)
      .map((text) => ({ elementIds: [], pageNumber: null, sectionName: null, text }));
  }
  const sources: DocumentSearchSource[] = [];
  let sectionName: string | null = null;
  for (const page of document.pages) {
    for (const element of [...page.elements].sort((left, right) => (left.order ?? 0) - (right.order ?? 0))) {
      const text = elementText(element);
      if (!text) continue;
      if (element.type === "heading") sectionName = formatHeading(element, text);
      sources.push({ elementIds: [element.id, ...(element.source_element_ids ?? [])], pageNumber: page.pageNumber, sectionName, text });
    }
  }
  return sources;
}

export function searchDocumentSources(sources: DocumentSearchSource[], query: string, match: DocumentKeywordMatch): DocumentSearchResult[] {
  const normalizedQuery = documentHighlightQuery(query, match).replace(/^"|"$/gu, "").toLocaleLowerCase("vi");
  const terms = match === "EXACT" ? [normalizedQuery] : [...new Set(normalizedQuery.split(/\s+/u).filter(Boolean))];
  if (!terms.length) return [];
  return sources.flatMap((source) => {
    const normalizedText = source.text.normalize("NFC").toLocaleLowerCase("vi");
    const indexes = terms.map((term) => normalizedText.indexOf(term)).filter((index) => index >= 0);
    if (!indexes.length) return [];
    return [{ ...source, excerpt: createSearchExcerpt(source.text, Math.min(...indexes)) }];
  });
}

function elementText(element: SearchableElement): string {
  if (element.text?.trim()) return element.text.replace(/\s+/gu, " ").trim();
  if (element.normalized_rows?.length) return element.normalized_rows.map((row) => row.raw_cells.join(" · ")).join("\n").trim();
  if (element.rows?.length) return element.rows.map((row) => row.join(" · ")).join("\n").trim();
  if (element.cells?.length) return element.cells.map((row) => row.map((cell) => cell.text).join(" · ")).join("\n").trim();
  return "";
}

function formatHeading(element: SearchableElement, text: string): string {
  const title = element.heading_title?.trim() || text;
  const number = element.heading_number?.trim();
  return number && !title.startsWith(number) ? `${number} ${title}` : title;
}

function createSearchExcerpt(text: string, matchIndex: number, maxLength = 240): string {
  const normalized = text.replace(/\s+/gu, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const start = Math.max(0, matchIndex - Math.floor(maxLength * 0.4));
  const end = Math.min(normalized.length, start + maxLength);
  return `${start > 0 ? "…" : ""}${normalized.slice(start, end).trim()}${end < normalized.length ? "…" : ""}`;
}
