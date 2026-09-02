export interface PdfLayoutTextItem { str: string; x: number; y: number; width: number; height: number; fontName: string }

export interface PdfLayoutLine {
  text: string;
  cells: string[];
  bbox: [number, number, number, number];
  fontSize: number;
  bold: boolean;
  italic: boolean;
  runs: Array<{ text: string; bold?: boolean; italic?: boolean }>;
  lineId: string;
  regionId: string;
  columnIndex: number;
  alignment: "left" | "center" | "right" | "justify";
}

interface LineSegment extends Omit<PdfLayoutLine, "regionId" | "columnIndex" | "alignment"> {
  baseline: number;
  items: PdfLayoutTextItem[];
  spansColumns?: boolean;
  columnIndex?: number;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)]!;
}

function printable(value: string): string {
  return [...value.normalize("NFC")].filter((character) => {
    const code = character.charCodeAt(0);
    return code === 9 || code >= 32 && code !== 127;
  }).join("").trim();
}

function makeSegment(items: PdfLayoutTextItem[], pageNumber: number, sequence: number): LineSegment {
  let text = "";
  let cell = "";
  let previousRight: number | undefined;
  const cells: string[] = [];
  const runs: Array<{ text: string; bold?: boolean; italic?: boolean }> = [];
  const appendRun = (value: string, bold: boolean, italic: boolean) => {
    const previous = runs.at(-1);
    if (previous && previous.bold === bold && previous.italic === italic) previous.text += value;
    else runs.push({ text: value, bold, italic });
  };
  for (const item of items) {
    const gap = previousRight === undefined ? 0 : item.x - previousRight;
    let separator = "";
    if (gap > Math.max(item.height * 2, 18)) {
      if (cell.trim()) cells.push(cell.trim());
      cell = "";
      text += " \t ";
      separator = " \t ";
    } else if (gap > Math.max(item.height * 0.1, 1.5)) {
      text += " ";
      cell += " ";
      separator = " ";
    }
    text += item.str;
    cell += item.str;
    appendRun(`${separator}${item.str}`, /bold|black|heavy|semibold/iu.test(item.fontName), /italic|oblique/iu.test(item.fontName));
    previousRight = item.x + item.width;
  }
  if (cell.trim()) cells.push(cell.trim());
  if (runs.length) { runs[0]!.text = runs[0]!.text.trimStart(); runs[runs.length - 1]!.text = runs[runs.length - 1]!.text.trimEnd(); }
  const compactRuns = runs.filter((run) => run.text);
  return {
    text: printable(text),
    cells,
    bbox: [
      Math.min(...items.map((item) => item.x)),
      Math.min(...items.map((item) => item.y)),
      Math.max(...items.map((item) => item.x + item.width)),
      Math.max(...items.map((item) => item.y + item.height)),
    ],
    fontSize: Math.max(...items.map((item) => item.height || 0), 1),
    bold: items.some((item) => /bold|black|heavy|semibold/iu.test(item.fontName)),
    italic: items.some((item) => /italic|oblique/iu.test(item.fontName)),
    runs: compactRuns,
    lineId: `p${pageNumber}-line-${sequence}`,
    baseline: median(items.map((item) => item.y)),
    items,
  };
}

function splitBaseline(items: PdfLayoutTextItem[], pageWidth: number): PdfLayoutTextItem[][] {
  const ordered = [...items].sort((left, right) => left.x - right.x);
  const typicalHeight = Math.max(median(ordered.map((item) => item.height).filter(Boolean)), 1);
  const threshold = Math.max(typicalHeight * 3, pageWidth * 0.045);
  const result: PdfLayoutTextItem[][] = [];
  let current: PdfLayoutTextItem[] = [];
  let previousRight: number | undefined;
  for (const item of ordered) {
    const gap = previousRight === undefined ? 0 : item.x - previousRight;
    if (current.length && gap > threshold) { result.push(current); current = []; }
    current.push(item);
    previousRight = Math.max(previousRight ?? item.x, item.x + item.width);
  }
  if (current.length) result.push(current);
  return result;
}

function columnBoundaries(baselines: LineSegment[][], pageWidth: number): number[] {
  const candidates: number[] = [];
  for (const segments of baselines) {
    const ordered = [...segments].sort((left, right) => left.bbox[0] - right.bbox[0]);
    for (let index = 1; index < ordered.length; index += 1) {
      const left = ordered[index - 1]!;
      const right = ordered[index]!;
      if (right.bbox[0] - left.bbox[2] >= pageWidth * 0.045) candidates.push((left.bbox[2] + right.bbox[0]) / 2);
    }
  }
  const clusters: number[][] = [];
  for (const candidate of candidates.sort((left, right) => left - right)) {
    const cluster = clusters.find((values) => Math.abs(median(values) - candidate) <= pageWidth * 0.06);
    if (cluster) cluster.push(candidate);
    else clusters.push([candidate]);
  }
  const boundaries = clusters.filter((cluster) => cluster.length >= 2 || candidates.length === 1).map(median);
  const startClusters: LineSegment[][] = [];
  const eligible = baselines.flat().filter((segment) => {
    const [left, , right] = segment.bbox;
    return !(Math.abs((left + right) / 2 - pageWidth / 2) <= pageWidth * 0.04 && right - left < pageWidth * 0.6);
  });
  for (const segment of eligible.sort((left, right) => left.bbox[0] - right.bbox[0])) {
    const cluster = startClusters.find((values) => Math.abs(median(values.map((value) => value.bbox[0])) - segment.bbox[0]) <= pageWidth * 0.06);
    if (cluster) cluster.push(segment);
    else startClusters.push([segment]);
  }
  const recurringStarts = startClusters.filter((cluster) => cluster.length >= 2).sort((left, right) => median(left.map((line) => line.bbox[0])) - median(right.map((line) => line.bbox[0])));
  for (let index = 1; index < recurringStarts.length; index += 1) {
    const left = recurringStarts[index - 1]!;
    const right = recurringStarts[index]!;
    const leftStart = median(left.map((line) => line.bbox[0]));
    const rightStart = median(right.map((line) => line.bbox[0]));
    if (rightStart - leftStart >= pageWidth * 0.2) {
      const leftEdge = median(left.map((line) => line.bbox[2]));
      boundaries.push((Math.min(leftEdge, rightStart) + rightStart) / 2);
    }
  }
  return boundaries.sort((left, right) => left - right).filter((boundary, index, values) => index === 0 || boundary - values[index - 1]! > pageWidth * 0.08);
}

function alignmentOf(segment: LineSegment, lane: { left: number; right: number }, pageWidth: number): PdfLayoutLine["alignment"] {
  const [left, , right] = segment.bbox;
  const width = right - left;
  const laneWidth = Math.max(lane.right - lane.left, 1);
  const tolerance = Math.max(segment.fontSize * 1.5, pageWidth * 0.012);
  if (Math.abs((left + right) / 2 - pageWidth / 2) <= tolerance && width < pageWidth * 0.9) return "center";
  if (Math.abs((left + right) / 2 - (lane.left + lane.right) / 2) <= tolerance && width < laneWidth * 0.9) return "center";
  if (Math.abs(right - lane.right) <= tolerance && left > lane.left + tolerance * 2) return "right";
  if (width >= laneWidth * 0.92 && segment.items.length > 2) return "justify";
  return "left";
}

/** Reconstructs physical lines, regions and reading order before canonical text is built. */
export function reconstructPdfLayout(items: PdfLayoutTextItem[], pageWidth: number, pageNumber: number): PdfLayoutLine[] {
  const baselineGroups: { baseline: number; items: PdfLayoutTextItem[] }[] = [];
  for (const item of items.filter((entry) => printable(entry.str)).sort((left, right) => right.y - left.y || left.x - right.x)) {
    const tolerance = Math.max(2, item.height * 0.25);
    const group = baselineGroups.find((candidate) => Math.abs(candidate.baseline - item.y) <= tolerance);
    if (group) { group.items.push(item); group.baseline = median(group.items.map((entry) => entry.y)); }
    else baselineGroups.push({ baseline: item.y, items: [item] });
  }
  baselineGroups.sort((left, right) => right.baseline - left.baseline);
  let sequence = 1;
  const splitGroups = baselineGroups.map((group) => splitBaseline(group.items, pageWidth));
  const segmented = baselineGroups.map((group, index) => {
    const split = splitGroups[index]!;
    const adjacentTabularRow = [splitGroups[index - 1], splitGroups[index + 1]].some((candidate) => (candidate?.length ?? 0) >= 3);
    // Three or more aligned zones repeated on an adjacent baseline are a row,
    // not independent newspaper-style columns. Keep the baseline together and
    // expose its gaps as cells so table grouping happens before reading order.
    if (split.length >= 3 && adjacentTabularRow) {
      const orderedItems = [...group.items].sort((left, right) => left.x - right.x);
      const row = makeSegment(orderedItems, pageNumber, sequence++);
      return row.text ? [row] : [];
    }
    return split.map((lineItems) => makeSegment(lineItems, pageNumber, sequence++)).filter((line) => line.text);
  });
  const boundaries = columnBoundaries(segmented, pageWidth);
  const flat = segmented.flat();
  for (const segment of flat) {
    const [left, , right] = segment.bbox;
    const centeredOnPage = Math.abs((left + right) / 2 - pageWidth / 2) <= pageWidth * 0.035;
    segment.spansColumns = boundaries.some((boundary) => left < boundary && right > boundary) || (boundaries.length > 0 && centeredOnPage && segment.text.length < 180);
    segment.columnIndex = segment.spansColumns ? 0 : boundaries.filter((boundary) => (left + right) / 2 > boundary).length + 1;
  }
  const ordered: LineSegment[] = [];
  let pending: LineSegment[] = [];
  const flush = () => {
    pending.sort((left, right) => left.columnIndex! - right.columnIndex! || right.baseline - left.baseline || left.bbox[0] - right.bbox[0]);
    ordered.push(...pending);
    pending = [];
  };
  for (const group of segmented) {
    const spanning = group.filter((segment) => segment.spansColumns);
    if (spanning.length) {
      flush();
      ordered.push(...spanning.sort((left, right) => left.bbox[0] - right.bbox[0]));
      pending.push(...group.filter((segment) => !segment.spansColumns));
    } else pending.push(...group);
  }
  flush();
  const laneBounds = new Map<number, { left: number; right: number }>();
  for (const segment of flat.filter((line) => !line.spansColumns)) {
    const current = laneBounds.get(segment.columnIndex!);
    laneBounds.set(segment.columnIndex!, { left: Math.min(current?.left ?? segment.bbox[0], segment.bbox[0]), right: Math.max(current?.right ?? segment.bbox[2], segment.bbox[2]) });
  }
  let regionSequence = 0;
  let activeRegion = new Map<number, string>();
  return ordered.map((segment) => {
    if (segment.spansColumns) {
      activeRegion = new Map();
      regionSequence += 1;
      return { ...segment, regionId: `p${pageNumber}-region-${regionSequence}`, columnIndex: 0, alignment: alignmentOf(segment, { left: 0, right: pageWidth }, pageWidth) };
    }
    const columnIndex = segment.columnIndex!;
    let regionId = activeRegion.get(columnIndex);
    if (!regionId) { regionSequence += 1; regionId = `p${pageNumber}-region-${regionSequence}`; activeRegion.set(columnIndex, regionId); }
    const lane = laneBounds.get(columnIndex) ?? { left: 0, right: pageWidth };
    return { ...segment, regionId, columnIndex, alignment: alignmentOf(segment, lane, pageWidth) };
  });
}
