export function countLiteralOccurrences(content: string, query: string): number {
  const identifiers = identifierTerms(query);
  const terms = identifiers.length ? identifiers : query.normalize("NFC").split(/\s+/u).filter((term) => term.length > 1);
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

export function identifierTerms(query: string): string[] {
  return query.normalize("NFC").match(/[\p{L}\p{N}]+(?:[._\-/][\p{L}\p{N}]+)*/gu)?.filter((term) => /\p{L}/u.test(term) && /\p{N}/u.test(term)) ?? [];
}
