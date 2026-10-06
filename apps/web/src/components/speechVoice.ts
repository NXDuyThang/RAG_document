import type { StructuredDocumentDto, StructuredElementDto } from "@document-rag/contracts";

export interface SpeechVoiceLike { lang: string; default?: boolean }
export interface SpeechSegment { text: string; lang: "vi-VN" | "en-US" }
export interface SpeechDocumentLine {
  id: string;
  type: "heading" | "paragraph" | "list" | "table";
  text: string;
  headingLevel?: number;
}

const englishAcronyms = new Set(["AI", "API", "CEO", "CRM", "CSS", "DOC", "DOCX", "HTML", "ID", "IT", "JWT", "KPI", "LLM", "OCR", "PDF", "QR", "RAG", "SQL", "UI", "URL", "UX", "XLS", "XLSX"]);
const englishWords = new Set(["account", "admin", "application", "browser", "chat", "cloud", "dashboard", "database", "demo", "digital", "download", "email", "file", "login", "online", "prompt", "search", "server", "software", "system", "upload", "user", "version", "web", "website", "workflow"]);
const vietnameseAbbreviations: Record<string, string> = {
  "BGDĐT": "Bộ Giáo dục và Đào tạo", "CP": "Chính phủ", "HĐND": "Hội đồng nhân dân", "NĐ": "Nghị định", "PGS": "Phó giáo sư", "QĐ": "Quyết định", "TNHH": "Trách nhiệm hữu hạn", "TP": "Thành phố", "TS": "Tiến sĩ", "THS": "Thạc sĩ", "TT": "Thông tư", "TTG": "Thủ tướng", "UBND": "Ủy ban nhân dân",
};
const vietnameseLetterNames: Record<string, string> = {
  A: "a", B: "bê", C: "xê", D: "dê", "Đ": "đê", E: "e", F: "ép", G: "giê", H: "hát", I: "i", J: "giây", K: "ca", L: "e lờ", M: "em", N: "en", O: "ô", P: "pê", Q: "quy", R: "e rờ", S: "ét", T: "tê", U: "u", V: "vê", W: "vê kép", X: "ích", Y: "i dài", Z: "dét",
  "0": "không", "1": "một", "2": "hai", "3": "ba", "4": "bốn", "5": "năm", "6": "sáu", "7": "bảy", "8": "tám", "9": "chín",
};

export function pickVietnameseVoice<T extends SpeechVoiceLike>(voices: T[]): T | undefined {
  return voices.find((voice) => voice.lang.toLowerCase() === "vi-vn")
    ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("vi"))
    ?? voices.find((voice) => voice.default)
    ?? voices[0];
}

export function vietnameseVoices<T extends SpeechVoiceLike>(voices: T[]): T[] {
  return voices.filter((voice) => voice.lang.toLowerCase().startsWith("vi"));
}

export function pickEnglishVoice<T extends SpeechVoiceLike>(voices: T[]): T | undefined {
  return voices.find((voice) => voice.lang.toLowerCase() === "en-us")
    ?? voices.find((voice) => voice.lang.toLowerCase() === "en-gb")
    ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("en"));
}

function speechToken(token: string): SpeechSegment {
  const punctuation = token.match(/^[([{“‘]*(.*?)[.,;:!?\])}”’]*$/u)?.[1] ?? token;
  const upper = punctuation.toLocaleUpperCase("vi-VN");
  if (/^(?:https?:\/\/|www\.|\S+@\S+\.\S+)/iu.test(punctuation)) return { text: punctuation, lang: "en-US" };
  if (englishAcronyms.has(upper)) return { text: [...upper].join(" "), lang: "en-US" };
  if (englishWords.has(punctuation.toLowerCase())) return { text: punctuation, lang: "en-US" };
  const codeParts = upper.split(/[-/.]/u);
  if (codeParts.some((part) => vietnameseAbbreviations[part])) {
    return { text: codeParts.map((part) => vietnameseAbbreviations[part] ?? spellVietnameseCode(part)).join(", "), lang: "vi-VN" };
  }
  if (/^(?=.*[A-ZĐ])(?=.*(?:[0-9]|[-/.])|[A-ZĐ]{2,}$)[A-ZĐ0-9./-]+$/u.test(punctuation)) return { text: codeParts.map(spellVietnameseCode).join(", "), lang: "vi-VN" };
  return { text: token, lang: "vi-VN" };
}

function spellVietnameseCode(value: string): string {
  return [...value].map((character) => vietnameseLetterNames[character] ?? character).join(" ");
}

export function buildSpeechSegments(text: string): SpeechSegment[] {
  const tokens = text.trim().split(/\s+/u).filter(Boolean);
  const segments: SpeechSegment[] = [];
  for (const token of tokens) {
    const next = speechToken(token);
    const previous = segments.at(-1);
    if (previous?.lang === next.lang) previous.text += ` ${next.text}`;
    else segments.push(next);
  }
  return segments;
}

export function splitSpeechText(text: string, maxLength = 240): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const sentences = normalized.match(/[^.!?;:]+[.!?;:]?|.+$/g) ?? [normalized];
  const chunks: string[] = [];
  for (const sentence of sentences.map((value) => value.trim()).filter(Boolean)) {
    if (sentence.length <= maxLength) { chunks.push(sentence); continue; }
    const words = sentence.split(" ");
    let current = "";
    for (const word of words) {
      if (!current) { current = word; continue; }
      if (`${current} ${word}`.length <= maxLength) current += ` ${word}`;
      else { chunks.push(current); current = word; }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

function elementLines(element: StructuredElementDto): SpeechDocumentLine[] {
  if (element.type === "image") {
    const text = element.caption?.replace(/\s+/gu, " ").trim();
    return text ? [{ id: element.id, type: "paragraph", text }] : [];
  }
  if (element.type === "table") {
    const rows = element.normalized_rows?.map((row) => {
      const normalizedByColumn = new Map(row.cells.map((cell) => [cell.column, cell.text.trim()]));
      const columnCount = Math.max(row.raw_cells.length, ...row.cells.map((cell) => cell.column), 0);
      return Array.from({ length: columnCount }, (_, index) => normalizedByColumn.get(index + 1) || row.raw_cells[index]?.trim() || "").filter(Boolean).join(" — ");
    })
      ?? element.rows?.map((row) => row.map((cell) => cell.trim()).filter(Boolean).join(" — "))
      ?? [];
    return rows.filter(Boolean).flatMap((text, rowIndex) => splitSpeechText(text, 1800).map((part, partIndex) => ({ id: `${element.id}-row-${rowIndex}-${partIndex}`, type: "table" as const, text: part })));
  }
  const text = element.text?.replace(/\s+/gu, " ").trim();
  if (!text) return [];
  const type = element.type === "heading" || element.type === "list" ? element.type : "paragraph";
  return splitSpeechText(text, 1800).map((part, partIndex) => ({ id: `${element.id}-${partIndex}`, type, text: part, headingLevel: element.heading_level }));
}

function isStandaloneListMarker(line: SpeechDocumentLine): boolean {
  return line.type !== "table" && /^(?:\(?\d+(?:\.\d+)*[.)]?|[a-zA-Z][.)]?|[ivxlcdmIVXLCDM]+[.)]|[-–—•])$/u.test(line.text.trim());
}

function mergeStandaloneListMarkers(lines: SpeechDocumentLine[]): SpeechDocumentLine[] {
  const merged: SpeechDocumentLine[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]!;
    const next = lines[index + 1];
    if (isStandaloneListMarker(current) && next && next.type !== "table" && !isStandaloneListMarker(next)) {
      merged.push({ id: `${current.id}-${next.id}`, type: "list", text: `${current.text} ${next.text}`, headingLevel: next.headingLevel });
      index += 1;
    } else merged.push(current);
  }
  return merged;
}

export function buildSpeechDocumentLines(structuredDocument: StructuredDocumentDto | Omit<StructuredDocumentDto, "documentId"> | null | undefined, fallbackText: string): SpeechDocumentLine[] {
  const structuredLines = structuredDocument?.pages.flatMap((page) => [...page.elements].sort((left, right) => left.order - right.order).flatMap(elementLines)) ?? [];
  if (structuredLines.length > 0) return mergeStandaloneListMarkers(structuredLines);
  return splitSpeechText(fallbackText, 1800).map((text, index) => ({ id: `fallback-${index}`, type: "paragraph", text }));
}

export function estimateSpeechSeconds(text: string, rate = 1): number {
  const words = text.trim().split(/\s+/u).filter(Boolean).length;
  return words === 0 ? 0 : Math.max(1, (words / (150 * Math.max(0.1, rate))) * 60);
}
