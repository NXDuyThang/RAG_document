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
  const ordered = links.filter(safePdfReadingLink).map(link => ({ link, term: compact(link.matchText).text })).filter(item => item.term).sort((a, b) => b.term.length - a.term.length);
  for (const { link, term } of ordered) {
    let from = 0, at: number;
    while ((at = source.text.indexOf(term, from)) >= 0) {
      const start = source.offsets[at]!.start, end = source.offsets[at + term.length - 1]!.end;
      if (!result.some(match => match.start < end && match.end > start)) result.push({ start, end, link });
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
