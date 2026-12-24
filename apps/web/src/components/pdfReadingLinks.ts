export interface PdfReadingLink { href: string; label: string; matchText: string; external?: boolean }
export interface PdfTextMatch { start: number; end: number; link: PdfReadingLink }

export function safePdfReadingLink(link: PdfReadingLink): boolean {
  if (/^\/(?:admin\/)?documents\/[a-f\d]{24}$/iu.test(link.href)) return true;
  try { return ["https:", "http:"].includes(new URL(link.href).protocol); } catch { return false; }
}

function compact(text: string) {
  const characters: string[] = [], offsets: Array<{ start: number; end: number }> = [];
  let offset = 0;
  for (const char of text) {
    const normalized = char.normalize("NFD").replace(/\p{M}|\s/gu, "").replace(/[–—]/gu, "-").toLocaleLowerCase("vi");
    for (let index = 0; index < normalized.length; index += 1) { characters.push(normalized[index]!); offsets.push({ start: offset, end: offset + char.length }); }
    offset += char.length;
  }
  return { text: characters.join(""), offsets };
}

/** Match confirmed relations across PDF spans/line breaks, without inventing links. */
export function pdfReadingMatches(text: string, links: PdfReadingLink[]): PdfTextMatch[] {
  const source = compact(text), result: PdfTextMatch[] = [];
  const candidates = links.filter(safePdfReadingLink).map(link => ({ link, term: compact(link.matchText).text }));
  const ordered = candidates.filter(item => item.term && !candidates.some(other => other.term === item.term && other.link.href !== item.link.href))
    .sort((a, b) => b.term.length - a.term.length);
  for (const { link, term } of ordered) {
    let from = 0, at: number;
    while ((at = source.text.indexOf(term, from)) >= 0) {
      const start = source.offsets[at]!.start, end = source.offsets[at + term.length - 1]!.end;
      const standalone = !/[\p{L}\p{N}]/u.test(text[start - 1] ?? "") && !/[\p{L}\p{N}]/u.test(text[end] ?? "");
      if (standalone && !result.some(match => match.start < end && match.end > start)) result.push({ start, end, link });
      from = at + term.length;
    }
  }
  return result.sort((a, b) => a.start - b.start);
}

export function pdfHighlightMatches(text: string, terms: string[]): Array<{ start: number; end: number }> {
  const source = compact(text), result: Array<{ start: number; end: number }> = [];
  for (const value of terms) {
    const term = compact(value).text;
    if (!term) continue;
    let from = 0, at: number;
    while ((at = source.text.indexOf(term, from)) >= 0) {
      result.push({ start: source.offsets[at]!.start, end: source.offsets[at + term.length - 1]!.end });
      from = at + term.length;
    }
  }
  return result;
}

/** Find one unambiguous, contiguous passage, even when PDF spans omit spaces. */
export function citationTextRange(text: string, excerpt: string): { start: number; end: number } | undefined {
  const source = compact(text);
  const lines = excerpt.split(/\n+|(?<=[.;!?])\s+/u);
  const fields = lines.flatMap(line => line.split(/\s*\|\s*/u)).map(line => line.replace(/^[^:]{1,45}:\s+/u, ""));
  const candidates = [...new Set([excerpt, ...lines, ...fields])]
    .map(value => value.trim())
    .filter(value => value.length >= 18 && value.split(/\s+/u).length >= 3)
    .map(value => compact(value).text)
    .sort((a, b) => b.length - a.length);
  for (const candidate of candidates) {
    if (!candidate) continue;
    const start = source.text.indexOf(candidate);
    if (start < 0 || source.text.indexOf(candidate, start + 1) >= 0) continue;
    return { start: source.offsets[start]!.start, end: source.offsets[start + candidate.length - 1]!.end };
  }
  return undefined;
}

interface ReadingRelation {
  relation: { source_document_id: string; target_document_id?: string | null; target_url?: string | null };
  targetDocument: { id: string; title: string; document_code?: string | null } | null;
  targetAccessDenied?: boolean;
}

/** Notes describe a relationship. Only the destination's own identity can anchor it in the text. */
export function documentReadingLinks(relations: ReadingRelation[], sourceId: string, basePath: string): PdfReadingLink[] {
  return relations.flatMap(({ relation, targetDocument, targetAccessDenied }) => {
    if (targetAccessDenied || relation.source_document_id !== sourceId) return [];
    if (targetDocument) {
      if (targetDocument.id === sourceId || targetDocument.id !== relation.target_document_id) return [];
      const href = basePath + "/" + targetDocument.id;
      return [targetDocument.document_code, targetDocument.title].filter((term): term is string => Boolean(term?.trim()))
        .map(matchText => ({ href, matchText, label: targetDocument.title })).filter(safePdfReadingLink);
    }
    if (relation.target_document_id) return [];
    const href = relation.target_url;
    const link = href ? { href, label: href, matchText: href, external: true } : null;
    return link && safePdfReadingLink(link) ? [link] : [];
  });
}

export function linkedReadingHtml(text: string, links: PdfReadingLink[], renderText: (text: string) => string): string {
  const attribute = (value: string) => value.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
  let end = 0;
  let html = "";
  for (const match of pdfReadingMatches(text, links)) {
    html += renderText(text.slice(end, match.start));
    html += '<a href="' + attribute(match.link.href) + '"' +
      (match.link.external ? ' target="_blank" rel="noopener noreferrer"' : '') +
      '>' + renderText(text.slice(match.start, match.end)) + '</a>';
    end = match.end;
  }
  return html + renderText(text.slice(end));
}
