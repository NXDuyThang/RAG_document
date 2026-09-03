export interface HeadingMatch { level: number; number?: string; title?: string }

const compact = (value: string) => value.normalize("NFC").replace(/\s+/gu, " ").trim();

export function listMarker(value: string): string | undefined {
  const conventional = /^\s*((?:[-–—•▪◦+*])|(?:\d+|[a-zA-ZđĐ])[.)])\s+/u.exec(value)?.[1];
  if (conventional) return conventional;
  // PDF symbol fonts commonly expose an arrow as U+F0E2. Arrow conclusions
  // also occur without a space in the source (for example, "=>Qua đây").
  return /^\s*(->|=>|➔|→|\uF0E2)\s*(?=[\p{L}\p{N}“"'([])/u.exec(value)?.[1];
}

export function normalizeLeadingListMarker(value: string): string {
  const text = compact(value);
  const marker = listMarker(text);
  if (!marker || !/^(?:->|=>|➔|→|\uF0E2)$/u.test(marker)) return text;
  const canonicalMarker = marker === "\uF0E2" ? "➔" : marker;
  return `${canonicalMarker} ${text.slice(text.indexOf(marker) + marker.length).trimStart()}`;
}

export function headingMatch(value: string, explicitLevel?: number): HeadingMatch | undefined {
  const text = compact(value);
  if (!text || text.length > 220) return undefined;
  const named = /^(PHẦN|CHƯƠNG|MỤC|ĐIỀU)\s+([\p{L}\d.-]+)\s*[:.)-]?\s*(.*)$/iu.exec(text);
  if (named) {
    const kind = named[1]!.toUpperCase();
    return { level: explicitLevel ?? (kind === "PHẦN" || kind === "CHƯƠNG" ? 1 : 2), number: named[2], title: named[3]?.trim() || undefined };
  }
  const roman = /^([IVXLCDM]+)[.)]\s+(.+)$/iu.exec(text);
  if (roman) return { level: explicitLevel ?? 1, number: roman[1], title: roman[2]?.trim() };
  const numeric = /^(\d+(?:\.\d+)*)(?:[.)]|[-–—])?\s+(.+)$/u.exec(text);
  if (numeric) return { level: explicitLevel ?? numeric[1]!.split(".").length, number: numeric[1], title: numeric[2]?.trim() };
  const letter = /^([a-zA-ZđĐ])(?:[.)]|[-–—])\s+(.+)$/u.exec(text);
  if (letter) return { level: explicitLevel ?? 3, number: letter[1], title: letter[2]?.trim() };
  if (explicitLevel || (text.length <= 120 && text === text.toUpperCase() && /\p{L}/u.test(text))) {
    return { level: explicitLevel ?? 1, title: text };
  }
  return undefined;
}

export function likelyHeading(value: string, signals: { explicitLevel?: number; bold?: boolean; fontSize?: number; medianFontSize?: number; centered?: boolean } = {}): HeadingMatch | undefined {
  const match = headingMatch(value, signals.explicitLevel);
  if (!match) return undefined;
  if (signals.explicitLevel) return match;
  const styleSignal = Boolean(signals.bold || signals.centered || (signals.fontSize && signals.medianFontSize && signals.fontSize >= signals.medianFontSize * 1.12));
  const numberedTitle = /^(?:\d+(?:\.\d+)*|[a-zA-ZđĐ])(?:[.)]|[-–—])\s+.+:\s*$/u.test(value);
  const strongPattern = /^(?:PHẦN|CHƯƠNG|MỤC|ĐIỀU)\s+/iu.test(value) || /^[IVXLCDM]+[.)]\s+/iu.test(value) || numberedTitle || value.trim() === value.trim().toUpperCase();
  if (/^(?:\d+(?:\.\d+)*|[a-zA-ZđĐ])(?:[.)]|[-–—])\s+/u.test(value) && !styleSignal && !strongPattern) return undefined;
  return match;
}
