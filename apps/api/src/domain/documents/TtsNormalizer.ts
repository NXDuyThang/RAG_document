import type { StructuredDocument } from "../processing/types";

/** Read only visible canonical content; never serialize processing metadata. */
export function buildTtsSources(document: StructuredDocument): string[] {
  return buildTtsEntries(document).map((entry) => entry.text);
}

export function buildTtsEntries(document: StructuredDocument): Array<{ element_id: string; text: string }> {
  const normalize = (text: string) => Array.from(text.normalize("NFC"))
    .filter((character) => character.charCodeAt(0) >= 32 || /\s/u.test(character))
    .join("").replace(/[\u200b\ufeff]/gu, "").replace(/\s+/gu, " ").trim();
  return document.pages.flatMap((page) => page.elements.flatMap((element) => {
    const sources: string[] = [];
    if (element.type === "table") {
      // Normalized rows replace raw rows; reading both duplicates the table.
      if (element.normalized_rows?.length) {
        for (const row of element.normalized_rows) sources.push(row.cells.map((cell) => normalize(cell.text)).filter(Boolean).join(" — "));
      } else {
        for (const row of element.rows ?? []) sources.push(row.map(normalize).filter(Boolean).join(" — "));
      }
    } else if (element.text) sources.push(element.text);
    if (element.caption) sources.push(element.caption);
    return sources.map(normalize).filter(Boolean).map((text) => ({ element_id: element.id, text }));
  }));
}

/** Keep source identifiers for transcript navigation; split by words where possible. */
export function splitTtsEntries(entries: Array<{ element_id: string | null; text: string }>, maxChars: number) {
  if (!Number.isSafeInteger(maxChars) || maxChars < 1) throw new Error("Invalid TTS input limit");
  return entries.flatMap((entry) => {
    const sections: Array<{ element_id: string | null; text: string }> = [];
    let remaining = entry.text.trim();
    while (remaining.length > maxChars) {
      let end = remaining.lastIndexOf(" ", maxChars);
      // Prefer a completed sentence in the latter half of the section. Avoid
      // very short fragments while keeping transcript/source ownership intact.
      const candidates = [...remaining.slice(0, maxChars + 1).matchAll(/[.!?…][”"')\]]*\s+/gu)];
      const sentence = candidates.at(-1);
      if (sentence && sentence.index! + sentence[0].trimEnd().length >= Math.floor(maxChars / 2)) end = sentence.index! + sentence[0].trimEnd().length;
      if (end <= 0) end = maxChars;
      // Never separate a UTF-16 surrogate pair.
      if (end > 0 && /[\uD800-\uDBFF]/u.test(remaining[end - 1]!)) end -= 1;
      if (end === 0) throw new Error("TTS input limit is too small");
      sections.push({ ...entry, text: remaining.slice(0, end).trim() });
      remaining = remaining.slice(end).trim();
    }
    if (remaining) sections.push({ ...entry, text: remaining });
    return sections;
  });
}
