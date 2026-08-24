interface HighlightedTextProps {
  text: string;
  query: string;
  enabled: boolean;
}

export default function HighlightedText({ text, query, enabled }: HighlightedTextProps) {
  const terms = uniqueTerms(query);
  if (!enabled || terms.length === 0) return <>{text}</>;

  const pattern = new RegExp(`(${terms.map(escapeRegExp).sort((left, right) => right.length - left.length).join("|")})`, "giu");
  return <>{text.split(pattern).map((part, index) => index % 2 === 1
    ? <mark key={`${index}:${part}`} style={{ background: "#fde047", color: "#1e293b", borderRadius: "2px", padding: "0 2px" }}>{part}</mark>
    : part)}</>;
}

function uniqueTerms(query: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of query.normalize("NFC").split(/\s+/u).map((value) => value.trim()).filter(Boolean)) {
    const normalized = term.toLocaleLowerCase("vi");
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    terms.push(term);
  }
  return terms;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
