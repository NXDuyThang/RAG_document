import pdf from "pdf-parse";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import * as XLSX from "xlsx";
import { decodePlainText } from "../processing/PlainTextExtractor";
import type { DocumentFileVersion } from "./types";

export async function versionText({ file, content }: {file: DocumentFileVersion; content: Buffer}) {
  try {
    switch (file.file_type) {
      case "TXT": case "MD": return decodePlainText(content);
      case "PDF": return (await pdf(content)).text;
      case "DOCX": return (await mammoth.extractRawText({ buffer: content })).value;
      case "DOC": return (await new WordExtractor().extract(content)).getBody();
      case "XLS": case "XLSX": {
        const book = XLSX.read(content, { type: "buffer" });
        return book.SheetNames.map(name => name + "\n" + XLSX.utils.sheet_to_csv(book.Sheets[name]!)).join("\n");
      }
    }
  } catch { return ""; }
  return "";
}

const lines = (text: string) => text.normalize("NFC").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
// Match occurrences in order, then retain the longest increasing sequence of positions.
// Memory stays linear even for large spreadsheets with many repeated rows.
export function compareText(before: string, after: string) {
  const left = lines(before), right = lines(after);
  if (!left.length || !right.length) return null;
  const positions = new Map<string, number[]>();
  for (let i = right.length - 1; i >= 0; i--) {
    const line = right[i]!;
    if (!positions.has(line)) positions.set(line, []);
    positions.get(line)!.push(i);
  }
  const matches: { left: number; right: number; prev: number }[] = [], tails: number[] = [];
  left.forEach((line, i) => {
    const j = positions.get(line)?.pop();
    if (j === undefined) return;
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (matches[tails[mid]!]!.right < j) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = matches.push({ left: i, right: j, prev: tails[lo - 1] ?? -1 }) - 1;
  });
  const keptLeft = new Set<number>(), keptRight = new Set<number>();
  for (let idx = tails.at(-1) ?? -1; idx >= 0;) {
    const match = matches[idx]!;
    keptLeft.add(match.left); keptRight.add(match.right); idx = match.prev;
  }
  function changes(values: string[], kept: Set<number>) {
    const items: { line: number; text: string }[] = [];
    for (let i = 0; i < values.length && items.length < 100; i++) {
      if (!kept.has(i)) {
        const text = values[i]!;
        items.push({ line: i + 1, text: text.length > 1000 ? text.slice(0, 1000) + "…" : text });
      }
    }
    return { count: values.length - kept.size, items };
  }
  return { removed: changes(left, keptLeft), added: changes(right, keptRight) };
}
