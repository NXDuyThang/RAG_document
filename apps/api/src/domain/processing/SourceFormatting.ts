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

function paragraphStyle(xml: string, runs: StructuredTextRunDto[], contentWidth: number): StructuredElementStyleDto | undefined {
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
  // Word often places signatures using leading tab stops rather than w:jc.
  // Project a right-side tab into the existing alignment fields, not text.
  const stops = [...properties.matchAll(/<w:tab\b[^>]*w:pos="([^"]+)"[^>]*\/?\s*>/giu)].map(match => twips(match[1])).filter((value): value is number => value !== undefined).sort((a, b) => a - b);
  let leadingTabs = 0;
  for (const token of xml.replace(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/giu, "").matchAll(/<w:tab\b[^>]*\/>|<w:t\b[^>]*>([\s\S]*?)<\/w:t>/giu)) {
    if (token[1]?.trim()) break;
    if (token[0].startsWith("<w:tab")) leadingTabs += 1;
  }
  const stop = stops[Math.min(leadingTabs - 1, stops.length - 1)];
  const textLength = runs.map(run => run.text).join("").trim().length;
  if (!alignment && textLength > 0 && textLength <= 160 && leadingTabs > 0 && stop !== undefined && stop >= contentWidth * .55) Object.assign(style, { alignment: "right", firstLineIndent: 0, indentLeft: 0, indentRight: 0 });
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

export async function extractDocxParagraphFormatting(content: Buffer, options: { includeTableParagraphs?: boolean; resolveStyles?: boolean } = {}): Promise<DocxParagraphFormatting[]> {
  const archive = await JSZip.loadAsync(content);
  const documentXml = await archive.file("word/document.xml")?.async("string");
  if (!documentXml) return [];
  const body = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/iu.exec(documentXml)?.[1] ?? "";
  const section = /<w:sectPr\b[^>]*>([\s\S]*?)<\/w:sectPr>/iu.exec(body)?.[1] ?? "";
  const pageWidth = Number(section.match(/<w:pgSz\b[^>]*w:w="([^"]+)"/iu)?.[1] ?? 12240) / 20;
  const margins = section.match(/<w:pgMar\b([^>]*)/iu)?.[1] ?? "";
  const contentWidth = Math.max(1, pageWidth - Number(margins.match(/w:left="([^"]+)"/iu)?.[1] ?? 1440) / 20 - Number(margins.match(/w:right="([^"]+)"/iu)?.[1] ?? 1440) / 20);
  const stylesXml = options.resolveStyles ? await archive.file("word/styles.xml")?.async("string") ?? "" : "";
  const styles = new Map([...stylesXml.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/giu)].map(match => [match[1]!, match[2]!]));
  const defaults = /<w:docDefaults\b[^>]*>([\s\S]*?)<\/w:docDefaults>/iu.exec(stylesXml)?.[1] ?? "";
  const inherited = (styleId: string | undefined, seen = new Set<string>()): StructuredElementStyleDto => {
    if (!styleId || seen.has(styleId)) return {};
    seen.add(styleId);
    const xml = styles.get(styleId) ?? "";
    return { ...inherited(attribute(xml, "basedOn"), seen), ...paragraphStyle(xml, [], contentWidth) };
  };
  const blocks = options.includeTableParagraphs ? /<w:p\b[^>]*>[\s\S]*?<\/w:p>/giu : /<w:p\b[^>]*>[\s\S]*?<\/w:p>|<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/giu;
  return [...body.matchAll(blocks)].flatMap((match) => {
    const xml = match[0];
    if (/^<w:tbl\b/iu.test(xml)) return [];
    const runs = paragraphRuns(xml);
    const text = runs.map((run) => run.text).join("").trim().normalize("NFC");
    if (!text && !options.includeTableParagraphs) return [];
    const base = options.resolveStyles ? { ...paragraphStyle(defaults, [], contentWidth), ...inherited(attribute(xml, "pStyle")) } : {};
    const direct = paragraphStyle(xml, runs, contentWidth);
    return [{ text, style: options.resolveStyles ? { ...base, ...direct } : direct, runs }];
  });
}
