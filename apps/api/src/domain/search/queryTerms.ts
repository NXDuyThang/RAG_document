export function countLiteralOccurrences(content: string, query: string): number {
  const terms = literalQueryTerms(query);
  const normalized = content.normalize("NFC").toLocaleLowerCase("vi");
  const spans: Array<{ start: number; end: number }> = [];
  for (const term of [...new Set(terms.map((value) => value.toLocaleLowerCase("vi")))].sort((left, right) => right.length - left.length)) {
    let offset = 0;
    while ((offset = normalized.indexOf(term, offset)) >= 0) {
      spans.push({ start: offset, end: offset + term.length });
      offset += Math.max(1, term.length);
    }
  }
  const unique: Array<{ start: number; end: number }> = [];
  for (const span of spans.sort((left, right) => left.start - right.start || right.end - left.end)) {
    if (!unique.some((existing) => span.start >= existing.start && span.end <= existing.end)) unique.push(span);
  }
  return unique.length;
}

export function keywordTextQuery(query: string): string {
  const parsed = parseKeywordQuery(query);
  const sanitized = [...parsed.value].map((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127 || character === '"' || character === "\\" ? " " : character;
  }).join("").replace(/\s+/gu, " ").trim();
  if (!sanitized) return "";
  return parsed.exact ? `"${sanitized}"` : sanitized;
}

export function isExactKeywordQuery(query: string): boolean {
  return parseKeywordQuery(query).exact;
}

export function literalQueryTerms(query: string): string[] {
  const parsed = parseKeywordQuery(query);
  if (!parsed.value) return [];
  if (parsed.exact) return [parsed.value];
  const identifiers = identifierTerms(parsed.value);
  return identifiers.length ? identifiers : parsed.value.split(/\s+/u).filter((term) => term.length > 1);
}

export function identifierTerms(query: string): string[] {
  return query.normalize("NFC").match(/[\p{L}\p{N}]+(?:[._\-/][\p{L}\p{N}]+)*/gu)?.filter((term) => /\p{L}/u.test(term) && /\p{N}/u.test(term)) ?? [];
}

function parseKeywordQuery(query: string): { exact: boolean; value: string } {
  const normalized = query.normalize("NFC").replace(/\s+/gu, " ").trim();
  const exact = normalized.length >= 2 && normalized.startsWith('"') && normalized.endsWith('"');
  const value = exact ? normalized.slice(1, -1).trim() : normalized.replace(/"/gu, " ").replace(/\s+/gu, " ").trim();
  return { exact, value };
}
