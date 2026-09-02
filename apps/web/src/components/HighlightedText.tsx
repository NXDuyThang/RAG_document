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

export function searchHighlightTerms(query: string): string[] {
  const normalized = query.normalize("NFC").replace(/\s+/gu, " ").trim();
  const exact = normalized.length >= 2 && normalized.startsWith('"') && normalized.endsWith('"');
  if (exact) {
    const phrase = normalized.slice(1, -1).trim();
    return phrase ? [phrase] : [];
  }
  const seen = new Set<string>();
  return normalized.replace(/"/gu, " ").split(/\s+/u).map((term) => term.trim()).filter((term) => {
    if (!term) return false;
    const key = term.toLocaleLowerCase("vi");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const uniqueTerms = searchHighlightTerms;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
