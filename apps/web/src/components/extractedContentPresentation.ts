import type { StructuredElementStyleDto } from "@document-rag/contracts";

export type ExtractedTableRole = "key-value" | "data";

function isShortLabel(value: string) {
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= 40 && /[:：]$/u.test(normalized);
}

/** Uses table shape only, never document-template phrases or fixed column widths. */
export function classifyExtractedTable(rows: string[][]): ExtractedTableRole {
  const columnCount = Math.max(0, ...rows.map((row) => row.length));
  if (columnCount >= 2 && columnCount % 2 === 0 && rows.length <= 20) {
    let labels = 0;
    let candidates = 0;
    for (const row of rows) {
      for (let column = 0; column < columnCount; column += 2) {
        const label = row[column] ?? "";
        const value = row[column + 1] ?? "";
        if (!label.trim() && !value.trim()) continue;
        candidates += 1;
        if (isShortLabel(label)) labels += 1;
      }
    }
    if (candidates > 0 && labels / candidates >= 0.6) return "key-value";
  }
  return "data";
}

/** Source geometry varies by parser; the AI/Search reader keeps emphasis only. */
export function extractedSourceStyle(style: StructuredElementStyleDto | undefined) {
  if (!style) return {};
  return {
    ...(style.bold !== undefined ? { fontWeight: style.bold ? "bold" as const : "normal" as const } : {}),
    ...(style.italic !== undefined ? { fontStyle: style.italic ? "italic" as const : "normal" as const } : {}),
    ...(style.underline !== undefined ? { textDecoration: style.underline ? "underline" as const : "none" as const } : {}),
  };
}

export function extractedBlockStyle(type: string, headingLevel?: number) {
  if (type === "heading") {
    const fontSize = headingLevel === 1 ? "1.5rem" : headingLevel === 2 ? "1.3rem" : "1.15rem";
    return { margin: headingLevel === 1 ? "28px 0 12px" : "22px 0 9px", textAlign: "left" as const, fontWeight: 700, fontSize, lineHeight: 1.4, color: "#0f172a" };
  }
  if (type === "list") return { margin: "8px 0", paddingLeft: "24px", textIndent: "-16px", textAlign: "left" as const, lineHeight: 1.7 };
  return { margin: "10px 0", textIndent: 0, textAlign: "left" as const, lineHeight: 1.7 };
}
