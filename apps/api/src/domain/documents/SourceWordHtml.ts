import mammoth from "mammoth";
import JSZip from "jszip";
import { extractDocxParagraphFormatting } from "../processing/SourceFormatting";

// Only these generated tags/styles enter the HTML response. Source XML/HTML,
// hyperlinks, style maps, file paths and external image URLs are never emitted.
interface WordNode {
  type: string; children?: WordNode[]; value?: string; styleName?: string; styleId?: string;
  alignment?: string; numbering?: { level: string; isOrdered: boolean };
  isBold?: boolean; isItalic?: boolean; isUnderline?: boolean; isStrikethrough?: boolean;
  verticalAlignment?: string; font?: string; fontSize?: number;
  colSpan?: number; rowSpan?: number; contentType?: string;
  readAsBuffer?: () => Promise<Buffer>;
  noteType?: string; noteId?: string; body?: WordNode[];
  notes?: { resolve: (reference: WordNode) => WordNode | null };
}
const escape = (text: string) => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;").replace(/'/gu, "&#39;");
const numeric = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined;
const textOf = (node: WordNode): string => node.type === "text" ? node.value ?? "" : node.type === "tab" ? "\t" : node.type === "break" ? "\n" : (node.children ?? []).map(textOf).join("");
const normal = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
const levelOf = (node: WordNode) => Math.trunc(numeric(Number(node.numbering?.level), 0, 8) ?? 0);
const fonts = ["Times New Roman", "Arial", "Calibri", "Cambria", "Tahoma", "Verdana"];
function sourceFontCss(xml: string): string[] {
  const properties = /<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/iu.exec(xml)?.[1] ?? "";
  const font = /<w:rFonts\b[^>]*w:(?:ascii|hAnsi)="([^"]+)"/iu.exec(properties)?.[1];
  const safeFont = fonts.find(value => value.toLowerCase() === font?.toLowerCase());
  const size = numeric(Number(/<w:sz\b[^>]*w:val="(\d+)"/iu.exec(properties)?.[1]) / 2, 10, 28);
  const css = [safeFont ? `font-family:'${safeFont}'` : "", size ? `font-size:${size}pt` : ""].filter(Boolean);
  for (const [tag, property, on, off] of [["b", "font-weight", "700", "400"], ["i", "font-style", "italic", "normal"]]) {
    const match = new RegExp(`<w:${tag}\\b([^>]*)>`, "iu").exec(properties);
    if (match) css.push(`${property}:${/w:val="(?:0|false|off)"/iu.test(match[1]!) ? off : on}`);
  }
  return css;
}

export async function renderSourceWordHtml(content: Buffer, maxBytes: number): Promise<string> {
  const formats = await extractDocxParagraphFormatting(content, { includeTableParagraphs: true, resolveStyles: true });
  const queues = new Map<string, typeof formats>();
  for (const format of formats) { const key = normal(format.text); const queue = queues.get(key) ?? []; queue.push(format); queues.set(key, queue); }
  const zip = await JSZip.loadAsync(content);
  const xml = await zip.file("word/document.xml")?.async("string") ?? "";
  const imageSizes = [...xml.matchAll(/<w:drawing\b[^>]*>([\s\S]*?)<\/w:drawing>/giu)].map(match => {
    const extent = /<wp:extent\b([^>]*)/iu.exec(match[1]!)?.[1] ?? "";
    return { width: numeric(Number(/\bcx="(\d+)"/iu.exec(extent)?.[1]) / 9525, 1, 2000), height: numeric(Number(/\bcy="(\d+)"/iu.exec(extent)?.[1]) / 9525, 1, 4000) };
  });
  const stylesXml = await zip.file("word/styles.xml")?.async("string") ?? "";
  const styles = new Map([...stylesXml.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/giu)].map(match => [match[1]!, match[2]!]));
  const defaultFont = sourceFontCss(/<w:docDefaults\b[^>]*>([\s\S]*?)<\/w:docDefaults>/iu.exec(stylesXml)?.[1] ?? "");
  const styleFont = (id: string | undefined, seen = new Set<string>()): string[] => {
    if (!id || seen.has(id)) return [];
    seen.add(id);
    const style = styles.get(id) ?? "";
    const parent = /<w:basedOn\b[^>]*w:val="([^"]+)"/iu.exec(style)?.[1];
    return [...styleFont(parent, seen), ...sourceFontCss(style)];
  };
  const tables = xml.split(/<w:tbl(?:\s[^>]*)?>/iu).slice(1).map(fragment => {
    const properties = /<w:tblPr\b[^>]*>([\s\S]*?)<\/w:tblPr>/iu.exec(fragment)?.[1] ?? "";
    const grid = /<w:tblGrid\b[^>]*>([\s\S]*?)<\/w:tblGrid>/iu.exec(fragment)?.[1] ?? "";
    return {
      borderless: !/<w:(?:top|bottom|left|right|insideH|insideV)\b[^>]*w:val="(?!nil|none)[^"]+"/iu.test(properties) && !/<w:tblStyle\b[^>]*w:val="(?!TableNormal|NormalTable)[^"]+"/iu.test(properties),
      widths: [...grid.matchAll(/<w:gridCol\b[^>]*w:w="(\d+)"/giu)].map(match => numeric(Number(match[1]), 1, 32000) ?? 1),
    };
  });
  let root: WordNode | undefined;
  await mammoth.convertToHtml({ buffer: content }, {
    externalFileAccess: false, includeEmbeddedStyleMap: false, includeDefaultStyleMap: true,
    transformDocument: document => { root = document as WordNode; return document; },
    convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
  });
  if (!root) throw new Error("No Word document");
  let tableIndex = 0, imageIndex = 0, bytes = 0;
  const notes: { number: number; node: WordNode }[] = [];
  const noteNumbers = new Map<string, number>();
  const budget = (html: string) => { bytes += Buffer.byteLength(html); if (bytes > maxBytes) throw new Error("Reading rendition too large"); return html; };
  const renderChildren = async (nodes: WordNode[] = []): Promise<string> => {
    const result: string[] = [];
    for (let index = 0; index < nodes.length;) {
      const node = nodes[index]!;
      if (node.type === "paragraph" && node.numbering) {
        const group: WordNode[] = [];
        while (index < nodes.length && nodes[index]!.type === "paragraph" && nodes[index]!.numbering) group.push(nodes[index++]!);
        const list = async (start: number, level: number): Promise<{ html: string; next: number }> => {
          const tag = group[start]!.numbering!.isOrdered ? "ol" : "ul";
          let html = `<${tag}>`, at = start;
          while (at < group.length && levelOf(group[at]!) === level && (group[at]!.numbering!.isOrdered ? "ol" : "ul") === tag) {
            html += `<li>${await renderNode(group[at++]!, true)}`;
            while (at < group.length && levelOf(group[at]!) > level) { const nested = await list(at, levelOf(group[at]!)); html += nested.html; at = nested.next; }
            html += "</li>";
          }
          return { html: html + `</${tag}>`, next: at };
        };
        let at = 0;
        while (at < group.length) { const rendered = await list(at, levelOf(group[at]!)); result.push(rendered.html); at = rendered.next; }
      } else { result.push(await renderNode(node)); index += 1; }
    }
    return result.join("");
  };
  const renderNode = async (node: WordNode, inList = false): Promise<string> => {
    if (node.type === "text") {
      const value = node.value ?? "";
      return budget(/^[.\u2026_\s]{20,}$/u.test(value) ? `<span class="source-word-leader">${escape(value)}</span>` : escape(value));
    }
    if (node.type === "tab") return "&#8195;";
    if (node.type === "break") return "<br>";
    if (node.type === "noteReference") {
      const key = `${node.noteType}:${node.noteId}`;
      let number = noteNumbers.get(key);
      if (!number) {
        const note = root?.notes?.resolve(node);
        if (!note) return "";
        number = notes.length + 1; noteNumbers.set(key, number); notes.push({ number, node: note });
      }
      return `<sup>[${number}]</sup>`;
    }
    if (node.type === "image") {
      const size = imageSizes[imageIndex++];
      if (!node.readAsBuffer || !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(node.contentType ?? "")) return '<span class="source-word-image-note">[Ảnh trong bản gốc]</span>';
      const image = await node.readAsBuffer();
      const valid = node.contentType === "image/png" ? image.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" : node.contentType === "image/jpeg" ? image[0] === 255 && image[1] === 216 : node.contentType === "image/gif" ? /^GIF8[79]a/u.test(image.subarray(0, 6).toString()) : image.subarray(0, 4).toString() === "RIFF" && image.subarray(8, 12).toString() === "WEBP";
      if (!valid) return "";
      const dimensions = size?.width && size.height ? ` width="${Math.round(size.width)}" height="${Math.round(size.height)}"` : "";
      return budget(`<img alt="Ảnh trong tài liệu" loading="lazy"${dimensions} src="data:${node.contentType};base64,${image.toString("base64")}">`);
    }
    if (node.type === "paragraph") {
      const format = queues.get(normal(textOf(node)))?.shift();
      const style = format?.style;
      const css: string[] = [...defaultFont, ...styleFont(node.styleId)];
      const alignment = style?.alignment ?? node.alignment;
      if (["left", "center", "right", "justify"].includes(alignment ?? "")) css.push(`text-align:${alignment}`, `text-align-last:${alignment === "center" || alignment === "right" ? "auto" : "start"}`);
      for (const [field, property, low, high] of [["spaceBefore", "margin-top", 0, 72], ["spaceAfter", "margin-bottom", 0, 72], ["indentLeft", "padding-left", 0, 144], ["indentRight", "padding-right", 0, 144], ["firstLineIndent", "text-indent", -72, 144]] as const) {
        const value = numeric(style?.[field], low, high); if (value !== undefined && !(inList && field === "firstLineIndent")) css.push(`${property}:${value}pt`);
      }
      const line = numeric(style?.lineSpacing, 1.15, 2); if (line !== undefined) css.push(`line-height:${line}`);
      if (/^\s*\t/u.test(textOf(node)) && alignment === "right" && !node.alignment) css.push("margin-left:50%", "width:50%", "text-align:center", "text-align-last:auto", "text-indent:0");
      const heading = /^(?:heading|tiêu đề)\s*([1-6])$/iu.exec(node.styleName ?? "");
      const tag = heading ? `h${heading[1]}` : "p";
      const children = [...node.children ?? []];
      if (css.includes("margin-left:50%")) while (children[0]?.type === "run" && children[0].children?.[0]?.type === "tab") {
        const run = { ...children[0], children: children[0].children!.slice(1) }; children[0] = run;
        if (!run.children.length) children.shift();
      }
      const inner = await renderChildren(children);
      return `<${tag}${css.length ? ` style="${css.join(";")}"` : ""}>${inner || "<br>"}</${tag}>`;
    }
    if (node.type === "run") {
      let inner = await renderChildren(node.children);
      if (node.isBold) inner = `<strong>${inner}</strong>`;
      if (node.isItalic) inner = `<em>${inner}</em>`;
      if (node.isUnderline) inner = `<u>${inner}</u>`;
      if (node.isStrikethrough) inner = `<s>${inner}</s>`;
      if (node.verticalAlignment === "superscript" || node.verticalAlignment === "subscript") { const tag = node.verticalAlignment === "superscript" ? "sup" : "sub"; inner = `<${tag}>${inner}</${tag}>`; }
      const fontSize = numeric(node.fontSize, 10, 28);
      const font = fonts.find(value => value.toLowerCase() === node.font?.toLowerCase());
      const css = [...styleFont(node.styleId), fontSize ? `font-size:${fontSize}pt` : "", font ? `font-family:'${font}'` : ""].filter(Boolean).join(";");
      return css ? `<span style="${css}">${inner}</span>` : inner;
    }
    if (node.type === "table") {
      const table = tables[tableIndex++];
      const total = table?.widths.reduce((sum, width) => sum + width, 0) ?? 0;
      // Word grids can contain omitted/legacy columns that the logical tree
      // does not expose. Applying those widths to fewer cells crushes text.
      const visibleColumns = Math.max(0, ...(node.children ?? []).filter(row => row.type === "tableRow").map(row => (row.children ?? []).filter(cell => cell.type === "tableCell").reduce((sum, cell) => sum + (numeric(cell.colSpan, 1, 64) ?? 1), 0)));
      const columns = total && table?.widths.length === visibleColumns ? `<colgroup>${table.widths.map(width => `<col style="width:${(width / total * 100).toFixed(3)}%">`).join("")}</colgroup>` : "";
      return `<div class="source-word-table-scroll"><table${table?.borderless ? ' class="source-word-layout-table"' : ""}>${columns}<tbody>${await renderChildren(node.children)}</tbody></table></div>`;
    }
    if (node.type === "tableRow") return `<tr>${await renderChildren(node.children)}</tr>`;
    if (node.type === "tableCell") return `<td colspan="${Math.trunc(numeric(node.colSpan, 1, 64) ?? 1)}" rowspan="${Math.trunc(numeric(node.rowSpan, 1, 1000) ?? 1)}">${await renderChildren(node.children)}</td>`;
    // Hyperlinks intentionally retain their visible text without inventing or
    // activating a link that has not been confirmed by an Admin.
    return renderChildren(node.children);
  };
  let html = await renderChildren(root.children);
  if (notes.length) {
    html += '<section class="source-word-notes" aria-label="Chú thích">';
    for (const note of notes) html += `<div><sup>[${note.number}]</sup>${await renderChildren(note.node.body)}</div>`;
    html += "</section>";
  }
  if (Buffer.byteLength(html) > maxBytes) throw new Error("Reading rendition too large");
  return html;
}
