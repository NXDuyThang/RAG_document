export type AnswerBlock =
  | { type: "paragraph" | "quote"; text: string }
  | { type: "heading"; text: string; level: number }
  | { type: "code"; text: string; language: string }
  | { type: "list"; ordered: boolean; start: number; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][]; align: Array<"left" | "center" | "right"> };

// Split only unescaped pipes outside inline code. No HTML or generated links.
export function answerTableCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let codeFence = 0;
  const source = line.trim();
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === "\\" && index + 1 < source.length) {
      cell += source[index + 1] === "|" ? "|" : character + source[index + 1];
      index += 1;
    } else if (character === "`") {
      let length = 1;
      while (source[index + length] === "`") length += 1;
      codeFence = codeFence === length ? 0 : codeFence || length;
      cell += "`".repeat(length);
      index += length - 1;
    } else if (character === "|" && !codeFence) {
      cells.push(cell.trim());
      cell = "";
    } else cell += character;
  }
  cells.push(cell.trim());
  if (source.startsWith("|")) cells.shift();
  if (cells[cells.length - 1] === "" && source.endsWith("|") && !source.endsWith("\\|")) cells.pop();
  return cells;
}

const listItem = /^\s*(?:([-+*])\s+|(\d+)[.)]\s+)(.+)$/;

export function parseAnswer(content: string): AnswerBlock[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: AnswerBlock[] = [];
  const lineAt = (index: number): string => lines[index] ?? "";
  function tableAt(index: number) {
    if (!lines[index]?.includes("|") || !lines[index + 1]?.includes("|")) return undefined;
    const headers = answerTableCells(lineAt(index));
    const separators = answerTableCells(lineAt(index + 1));
    if (headers.length < 2 || headers.length !== separators.length || !separators.every((cell) => /^:?-{3,}:?$/.test(cell))) return undefined;
    return { headers, align: separators.map((cell): "left" | "center" | "right" => cell.endsWith(":") ? cell.startsWith(":") ? "center" : "right" : "left") };
  }
  for (let index = 0; index < lines.length;) {
    const line = lineAt(index);
    if (!line.trim()) { index += 1; continue; }
    const fence = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      const body: string[] = [];
      const closing = new RegExp(`^\\s*${fence[1]![0]!}{${fence[1]!.length},}\\s*$`);
      index += 1;
      while (index < lines.length && !closing.test(lineAt(index))) body.push(lineAt(index++));
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", text: body.join("\n"), language: fence[2]!.trim() });
      continue;
    }
    const table = tableAt(index);
    if (table) {
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && lineAt(index).trim() && lineAt(index).includes("|")) {
        const cells = answerTableCells(lineAt(index));
        // A malformed row stays visible as text; never silently discard values.
        if (cells.length !== table.headers.length) break;
        rows.push(cells);
        index += 1;
      }
      blocks.push({ type: "table", ...table, rows });
      continue;
    }
    const heading = /^\s{0,3}(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1]!.length, text: heading[2]! });
      index += 1;
      continue;
    }
    const item = listItem.exec(line);
    if (item) {
      const ordered = Boolean(item[2]);
      const items: string[] = [];
      while (index < lines.length) {
        const next = listItem.exec(lineAt(index));
        if (!next || Boolean(next[2]) !== ordered) break;
        items.push(next[3]!);
        index += 1;
      }
      blocks.push({ type: "list", ordered, start: Number(item[2] ?? 1), items });
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lineAt(index))) quote.push(lineAt(index++).replace(/^\s*>\s?/, ""));
      blocks.push({ type: "quote", text: quote.join("\n") });
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length && lineAt(index).trim() && !tableAt(index) && !listItem.test(lineAt(index)) && !/^\s*(?:#{1,6}\s|>|`{3,}|~{3,})/.test(lineAt(index))) paragraph.push(lineAt(index++));
    blocks.push({ type: "paragraph", text: paragraph.join("\n") });
  }
  return blocks;
}
