import type { StructuredElementDto, StructuredPageDto } from "@document-rag/contracts";
import { readingFlow, readingHasSourcePageNumber } from "../../../web/src/components/documentReadingFlow";
const line = (id: string, text: string, y: number, left = 60, right = 540): StructuredElementDto => ({ id, type: "paragraph", order: Number(id.slice(1)) || 0, text, bbox: [left, y, right, y + 12], line_id: id, source_line_ids: [id], style: { alignment: "center", fontSize: 12, bold: false, italic: false } });
const sentence = "Đây là một dòng văn bản được trích xuất từ tài liệu dùng để kiểm tra bố cục";
function page(elements: StructuredElementDto[]): StructuredPageDto { return { pageNumber: 1, width: 600, height: 840, elements }; }
test("reflows consecutive body lines, preserves emphasis and every source alias without mutating canonical data", () => {
  const source = page([line("e1", sentence, 700), { ...line("e2", sentence + ".", 680), source_element_ids: ["old2"] }]);
  const original = JSON.stringify(source);
  const result = readingFlow(source);
  expect(result).toHaveLength(1);
  expect(result[0]?.text).toBe(`${sentence} ${sentence}.`);
  expect(result[0]?.runs?.map(run => run.text).join("")).toBe(result[0]?.text);
  expect(result[0]?.__sourceElementIds).toEqual(["e1", "e2", "old2"]);
  expect(result[0]?.style?.alignment).toBe("justify");
  expect(JSON.stringify(source)).toBe(original);
});
test.each(["gap", "indent", "punctuation", "heading", "column", "font"])("does not merge distinct paragraphs/regions: %s", (reason) => {
  const first = line("e1", reason === "punctuation" ? sentence + "." : sentence, 700);
  const next = line("e2", sentence, reason === "gap" ? 650 : 680, reason === "indent" ? 84 : reason === "column" ? 310 : 60);
  if (reason === "heading") next.type = "heading";
  if (reason === "font") next.style!.fontSize = 16;
  expect(readingFlow(page([first, next]))).toHaveLength(2);
});
test("preserves the right-side signature region even when inferred alignment incorrectly says justify/left", () => {
  const source = page([line("e1", sentence + ".", 700), line("e2", sentence + ".", 660), line("e3", "Ngày … tháng … năm …", 250, 310, 540), line("e4", "Người hướng dẫn", 220, 390, 500)]);
  const result = readingFlow(source);
  expect(result.slice(-2).map(e => e.__readingStyle)).toEqual([expect.objectContaining({ marginLeft: "50%", width: "50%", textAlign: "center", textAlignLast: "auto" }), expect.objectContaining({ marginLeft: "50%", width: "50%", textAlign: "center", textAlignLast: "auto" })]);
});
test("does not shift ordinary short paragraphs to the signature column or rewrite unknown geometry", () => {
  const source = page([line("e1", sentence + ".", 700), line("e2", sentence + ".", 660), line("e3", "Đoạn kết.", 250, 60, 200)]);
  expect(readingFlow(source).at(-1)?.__readingStyle?.marginLeft).toBeUndefined();
  expect(readingFlow(page([{ id: "x", type: "paragraph", order: 0, text: sentence }]))[0]?.text).toBe(sentence);
  expect(readingFlow(page([{ ...line("e1", sentence, 700), bbox: [NaN, 0, 0, 0] }]))).toHaveLength(1);
});
test("centers source page numbers without merging them into body text", () => {
  const result = readingFlow(page([line("e1", sentence, 700), line("e2", sentence + ".", 680), line("e3", "10", 60, 295, 310)]));
  expect(result.at(-1)?.__readingStyle).toMatchObject({ textAlign: "center", textIndent: 0 });
  expect(result.at(-1)?.__readingStyle?.marginLeft).toBeUndefined();
  expect(readingHasSourcePageNumber(page([line("e3", "48", 60, 295, 310)]))).toBe(true);
  expect(readingHasSourcePageNumber(page([line("e3", "48", 600, 295, 310)]))).toBe(false);
});

test("sparse forms retain their right signature and two-column row without requiring two long body lines", () => {
  const source = page([line("e1", "Nhận xét", 700, 60, 350), line("e2", "Nội dung", 600, 60, 200), line("e3", "Điểm chữ: …", 400, 310, 540), line("e4", "Điểm số: …", 400, 60, 180), line("e5", "Người xác nhận", 250, 390, 500)]);
  const result = readingFlow(source);
  expect(result.map(e => e.id)).toEqual(["e1", "e2", "e4", "e3", "e5"]);
  expect(result[2]?.__readingStyle).toMatchObject({ display: "inline-block", width: "50%" });
  expect(result[4]?.__readingStyle).toMatchObject({ marginLeft: "50%", width: "50%" });
});

test("keeps a source-centered image caption centered without centering unrelated body paragraphs", () => {
  const p = page([{ id: "image", type: "image", order: 0, media_ref: "image" }, { id: "caption", type: "paragraph", order: 1, text: "Minh họa", style: { alignment: "center" } }, { id: "body", type: "paragraph", order: 2, text: sentence, style: { alignment: "center" } }]);
  const result = readingFlow(p);
  expect(result[1]?.__readingStyle).toMatchObject({ textAlign: "center", textIndent: 0 });
  expect(result[2]?.__readingStyle).toBeUndefined();
});

test.each(["\n", "\r\n", "\r"])("unwraps a source line break %j inside prose while keeping text and styled runs in sync", (newline) => {
  const source = page([{ id: "prose", type: "paragraph", order: 0, text: `Một câu đang đọc ${newline} tiếp tục ở dòng mới.`, source_element_ids: ["original-prose"], runs: [
    { text: "Một câu đang đọc ", bold: true }, { text: newline, italic: true }, { text: " tiếp tục ở dòng mới.", underline: true }
  ] }]);
  const original = JSON.stringify(source);
  const [result] = readingFlow(source);
  expect(result?.text).toBe("Một câu đang đọc tiếp tục ở dòng mới.");
  expect(result?.runs?.map(run => run.text).join("")).toBe(result?.text);
  expect(result?.runs?.find(run => run.bold)?.text).toBe("Một câu đang đọc ");
  expect(result?.runs?.find(run => run.underline)?.text).toBe("tiếp tục ở dòng mới.");
  expect(result?.__sourceElementIds).toEqual(["prose", "original-prose"]);
  expect(JSON.stringify(source)).toBe(original);
});

test.each(["\n\n", "\r\n \r\n", "\n \t\n"])("preserves explicit blank-line paragraph boundaries %j", (boundary) => {
  const text = `Đoạn thứ nhất.${boundary}Đoạn thứ hai.\nPhần tiếp theo.`;
  expect(readingFlow(page([{ id: "p", type: "paragraph", order: 0, text }]))[0]?.text).toBe(`Đoạn thứ nhất.${boundary}Đoạn thứ hai. Phần tiếp theo.`);
});

test.each(["- Mục thứ nhất", "• Mục thứ nhất", "1. Mục thứ nhất", "a) Mục thứ nhất"])("preserves a list entry inside a paragraph: %s", (entry) => {
  const text = `Các nội dung\n${entry}`;
  expect(readingFlow(page([{ id: "p", type: "paragraph", order: 0, text }]))[0]?.text).toBe(text);
});

test("does not unwrap headings, lists, tables, labels, right-aligned signatures or image captions", () => {
  const elements: StructuredElementDto[] = [
    { id: "h", type: "heading", order: 0, text: "Tên\nđề tài" },
    { id: "l", type: "list", order: 1, text: "Mục A\nMục B" },
    { id: "t", type: "table", order: 2, rows: [["A\nB", "C"]] },
    { id: "p", type: "paragraph", order: 3, text: "Người nhận:\nNguyễn Văn A" },
    { id: "s", type: "paragraph", order: 4, text: "Người ký\nNguyễn Văn A", style: { alignment: "right" } },
    { id: "i", type: "image", order: 5, media_ref: "image" },
    { id: "c", type: "paragraph", order: 6, text: "Hình 1\nMô tả", style: { alignment: "center" } }
  ];
  expect(readingFlow(page(elements)).map(e => e.text)).toEqual(elements.map(e => e.text));
});

test("handles empty or inconsistent text runs without changing canonical data or separate paragraph blocks", () => {
  const elements: StructuredElementDto[] = [
    { id: "a", type: "paragraph", order: 0 },
    { id: "b", type: "paragraph", order: 1, text: "" },
    { id: "c", type: "paragraph", order: 2, text: "\nĐoạn mới\n" },
    { id: "d", type: "paragraph", order: 3, text: "Dòng một\ndòng hai", runs: [{ text: "stale", bold: true }] },
    { id: "e", type: "paragraph", order: 4, text: "Đoạn khác" }
  ];
  const original = JSON.stringify(elements), result = readingFlow(page(elements));
  expect(result).toHaveLength(5);
  expect(result[2]?.text).toBe("\nĐoạn mới\n");
  expect(result[3]?.text).toBe("Dòng một dòng hai");
  expect(result[3]?.runs).toEqual([{ text: "stale", bold: true }]);
  expect(JSON.stringify(elements)).toBe(original);
});

test("unwraps multiple breaks split across formatting runs and leaves spreadsheet paragraphs unchanged", () => {
  const text = "Dòng đầu\r\n dòng giữa\ndòng cuối";
  const prose: StructuredElementDto = { id: "p", type: "paragraph", order: 0, text, runs: [{ text: "Dòng đầu\r", bold: true }, { text: "\n dòng giữa\n", italic: true }, { text: "dòng cuối" }] };
  const [result, spreadsheet] = readingFlow(page([prose, { ...prose, id: "sheet", source_type: "spreadsheet" }]));
  expect(result?.text).toBe("Dòng đầu dòng giữa dòng cuối");
  expect(result?.runs?.map(run => run.text).join("")).toBe(result?.text);
  expect(result?.runs).toEqual([{ text: "Dòng đầu ", bold: true }, { text: "dòng giữa ", italic: true }, { text: "dòng cuối" }]);
  expect(spreadsheet?.text).toBe(text);
  expect(spreadsheet?.runs).toEqual(prose.runs);
});
