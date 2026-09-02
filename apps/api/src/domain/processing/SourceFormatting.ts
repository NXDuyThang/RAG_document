import JSZip from "jszip";
import type { StructuredElementStyleDto, StructuredTextRunDto } from "@document-rag/contracts";

export interface DocxParagraphFormatting {
  text: string;
  style?: StructuredElementStyleDto;
  runs?: StructuredTextRunDto[];
}

const decodeXml = (value: string) => value
  .replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&quot;/gu, '"')
  .replace(/&apos;/gu, "'").replace(/&amp;/gu, "&");

function attribute(xml: string, element: string, name = "val"): string | undefined {
  return new RegExp(`<w:${element}\\b[^>]*\\bw:${name}="([^"]+)"[^>]*\\/?>(?:<\\/w:${element}>)?`, "iu").exec(xml)?.[1];
}

function enabled(xml: string, element: string): boolean | undefined {
  if (!new RegExp(`<w:${element}\\b`, "iu").test(xml)) return undefined;
  return !["0", "false", "off", "none"].includes((attribute(xml, element) ?? "1").toLowerCase());
}

function twips(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value) / 20;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function paragraphStyle(xml: string, runs: StructuredTextRunDto[]): StructuredElementStyleDto | undefined {
  const properties = /<w:pPr\b[^>]*>([\s\S]*?)<\/w:pPr>/iu.exec(xml)?.[1] ?? "";
  const alignmentValue = attribute(properties, "jc");
  const alignment = alignmentValue === "both" || alignmentValue === "distribute" ? "justify"
    : alignmentValue === "center" || alignmentValue === "right" || alignmentValue === "left" ? alignmentValue
      : undefined;
  const spacing = /<w:spacing\b([^>]*)\/?>(?:<\/w:spacing>)?/iu.exec(properties)?.[1] ?? "";
  const indentation = /<w:ind\b([^>]*)\/?>(?:<\/w:ind>)?/iu.exec(properties)?.[1] ?? "";
  const lineRule = /\bw:lineRule="([^"]+)"/iu.exec(spacing)?.[1];
  const lineValue = /\bw:line="([^"]+)"/iu.exec(spacing)?.[1];
  const lineSpacing = lineValue === undefined ? undefined : lineRule === "auto" || lineRule === undefined ? Number(lineValue) / 240 : undefined;
  const firstLine = twips(/\bw:firstLine="([^"]+)"/iu.exec(indentation)?.[1]);
  const hanging = twips(/\bw:hanging="([^"]+)"/iu.exec(indentation)?.[1]);
  const meaningfulRuns = runs.filter((run) => run.text.trim());
  const uniform = (key: "bold" | "italic" | "underline") => meaningfulRuns.length > 0 && meaningfulRuns.every((run) => run[key] === true) ? true : undefined;
  const style: StructuredElementStyleDto = {
    ...(alignment ? { alignment } : {}),
    ...(Number.isFinite(lineSpacing) && lineSpacing! >= 0.5 && lineSpacing! <= 5 ? { lineSpacing } : {}),
    ...(twips(/\bw:before="([^"]+)"/iu.exec(spacing)?.[1]) !== undefined ? { spaceBefore: twips(/\bw:before="([^"]+)"/iu.exec(spacing)?.[1]) } : {}),
    ...(twips(/\bw:after="([^"]+)"/iu.exec(spacing)?.[1]) !== undefined ? { spaceAfter: twips(/\bw:after="([^"]+)"/iu.exec(spacing)?.[1]) } : {}),
    ...(twips(/\bw:left="([^"]+)"/iu.exec(indentation)?.[1]) !== undefined ? { indentLeft: twips(/\bw:left="([^"]+)"/iu.exec(indentation)?.[1]) } : {}),
    ...(twips(/\bw:right="([^"]+)"/iu.exec(indentation)?.[1]) !== undefined ? { indentRight: twips(/\bw:right="([^"]+)"/iu.exec(indentation)?.[1]) } : {}),
    ...(firstLine !== undefined || hanging !== undefined ? { firstLineIndent: firstLine ?? -hanging! } : {}),
    ...(uniform("bold") ? { bold: true } : {}), ...(uniform("italic") ? { italic: true } : {}), ...(uniform("underline") ? { underline: true } : {}),
  };
  return Object.keys(style).length ? style : undefined;
}

function paragraphRuns(xml: string): StructuredTextRunDto[] {
  const runs: StructuredTextRunDto[] = [];
  for (const match of xml.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/giu)) {
    const runXml = match[1] ?? "";
    const properties = /<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/iu.exec(runXml)?.[1] ?? "";
    const text = [...runXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/giu)]
      .map((token) => token[1] !== undefined ? decodeXml(token[1]) : /^<w:tab/iu.test(token[0]) ? "\t" : "\n").join("").normalize("NFC");
    if (!text) continue;
    const run: StructuredTextRunDto = { text };
    const bold = enabled(properties, "b"); const italic = enabled(properties, "i"); const underline = enabled(properties, "u");
    if (bold !== undefined) run.bold = bold; if (italic !== undefined) run.italic = italic; if (underline !== undefined) run.underline = underline;
    const previous = runs.at(-1);
    if (previous && previous.bold === run.bold && previous.italic === run.italic && previous.underline === run.underline) previous.text += run.text;
    else runs.push(run);
  }
  if (runs.length) { runs[0]!.text = runs[0]!.text.trimStart(); runs[runs.length - 1]!.text = runs[runs.length - 1]!.text.trimEnd(); }
  return runs.filter((run) => run.text);
}

export async function extractDocxParagraphFormatting(content: Buffer): Promise<DocxParagraphFormatting[]> {
  const archive = await JSZip.loadAsync(content);
  const documentXml = await archive.file("word/document.xml")?.async("string");
  if (!documentXml) return [];
  const body = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/iu.exec(documentXml)?.[1] ?? "";
  return [...body.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>|<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/giu)].flatMap((match) => {
    const xml = match[0];
    if (/^<w:tbl\b/iu.test(xml)) return [];
    const runs = paragraphRuns(xml);
    const text = runs.map((run) => run.text).join("").trim().normalize("NFC");
    if (!text) return [];
    return [{ text, style: paragraphStyle(xml, runs), runs }];
  });
}
