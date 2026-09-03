import { StructureNormalizer } from "../../src/domain/processing/StructureNormalizer";
import { SemanticConverter } from "../../src/domain/processing/SemanticConverter";
import { chunkBlocks } from "../../src/domain/processing/Chunker";
import type { StructuredDocument, StructuredElement } from "../../src/domain/processing/types";

function normalize(elements: StructuredElement[], pageNumber = 1) {
  const document: StructuredDocument = {
    documentId: "doc",
    type: "structured_document",
    parserVersion: "fixture-physical",
    pages: [{ pageNumber, width: 800, height: 1000, elements }],
  };
  return new StructureNormalizer().normalize(document).pages[0]!.elements;
}


test("joins a wrapped physical paragraph into one logical paragraph", () => {
  const elements = normalize([
    { id: "line-1", type: "paragraph", order: 1, text: "Nguyễn Tuân là một nhà" },
    { id: "line-2", type: "paragraph", order: 2, text: "văn lớn." },
  ]);
  expect(elements).toHaveLength(1);
  expect(elements[0]).toMatchObject({
    id: "line-1",
    type: "paragraph",
    text: "Nguyễn Tuân là một nhà văn lớn.",
    source_element_ids: ["line-1", "line-2"],
  });
});

test("keeps spacing around a dash that connects two clauses across physical lines", () => {
  const elements = normalize([
    { id: "line-1", type: "paragraph", order: 1, text: "Nội dung vế thứ nhất -" },
    { id: "line-2", type: "paragraph", order: 2, text: "nội dung vế thứ hai." },
  ]);
  expect(elements).toHaveLength(1);
  expect(elements[0]?.text).toBe("Nội dung vế thứ nhất - nội dung vế thứ hai.");
});

test("joins an uppercase clause after a spaced dash when PDF layout is continuous", () => {
  const elements = normalize([
    { id: "line-1", type: "paragraph", order: 1, text: "Đà giang độc bắc lưu –", bbox: [72, 700, 500, 712], style: { fontSize: 12, bold: false } },
    { id: "line-2", type: "paragraph", order: 2, text: "Chỉ có Sông Đà chảy về hướng Bắc).", bbox: [72, 686, 350, 698], style: { fontSize: 12, bold: false } },
  ]);
  expect(elements).toHaveLength(1);
  expect(elements[0]?.text).toBe("Đà giang độc bắc lưu – Chỉ có Sông Đà chảy về hướng Bắc).");
});

test.each([
  { marker: "=>", source: "=>Qua đây", expected: "=> Qua đây" },
  { marker: "➔", source: "➔Vẻ đẹp", expected: "➔ Vẻ đẹp" },
  { marker: "\uF0E2", source: "\uF0E2 Từ những đặc điểm", expected: "➔ Từ những đặc điểm" },
])("normalizes a PDF arrow marker $marker without merging it into its text", ({ source, expected }) => {
  const elements = normalize([{ id: "arrow", type: "list", order: 1, text: source, list_marker: source[0] }]);
  expect(elements[0]?.text).toBe(expected);
});

test("still joins a word split by a line-ending hyphen", () => {
  const elements = normalize([
    { id: "line-1", type: "paragraph", order: 1, text: "Phạm vi toàn quốc-" },
    { id: "line-2", type: "paragraph", order: 2, text: "gia được áp dụng." },
  ]);
  expect(elements).toHaveLength(1);
  expect(elements[0]?.text).toBe("Phạm vi toàn quốc-gia được áp dụng.");
});

test("joins a wrapped list continuation without changing its logical type", () => {
  const elements = normalize([
    { id: "list-1", type: "list", order: 1, text: "- Nội dung danh sách còn tiếp", list_marker: "-", bbox: [108, 716, 526, 728], style: { fontSize: 12, bold: false } },
    { id: "line-2", type: "paragraph", order: 2, text: "ở dòng vật lý kế tiếp.", bbox: [72, 702, 526, 714], style: { fontSize: 12, bold: false } },
  ]);
  expect(elements).toHaveLength(1);
  expect(elements[0]).toMatchObject({ type: "list", text: "- Nội dung danh sách còn tiếp ở dòng vật lý kế tiếp." });
});

test.each([
  { fontSize: 10, bulletX: 90, bodyX: 60 },
  { fontSize: 14, bulletX: 126, bodyX: 84 },
  { fontSize: 18, bulletX: 162, bodyX: 108 },
])("normalizes hanging list indentation relative to font size: $fontSize", ({ fontSize, bulletX, bodyX }) => {
  const elements = normalize([
    { id: "list", type: "list", order: 1, text: "- Một list item chưa kết thúc", list_marker: "-", bbox: [bulletX, 700, 500, 700 + fontSize], style: { fontSize, bold: false } },
    { id: "continuation", type: "paragraph", order: 2, text: "tiếp tục ở dòng sau.", bbox: [bodyX, 700 - fontSize - 2, 500, 698], style: { fontSize, bold: false } },
  ]);
  expect(elements).toHaveLength(1);
});

test("does not merge an ambiguous list and paragraph with incompatible layout", () => {
  const elements = normalize([
    { id: "list", type: "list", order: 1, text: "- Một list item chưa kết thúc", list_marker: "-", bbox: [180, 700, 500, 712], style: { fontSize: 12, bold: false } },
    { id: "paragraph", type: "paragraph", order: 2, text: "tiếp tục nhưng ở cột khác.", bbox: [40, 686, 300, 698], style: { fontSize: 12, bold: false } },
  ]);
  expect(elements).toHaveLength(2);
});

test("merges a capitalized continuation only when the previous line fills the same text column", () => {
  const merged = normalize([
    { id: "list", type: "list", order: 1, text: "- Nội dung kéo dài đến", list_marker: "-", bbox: [88, 700, 526, 712], style: { fontSize: 12, bold: false } },
    { id: "proper-name", type: "paragraph", order: 2, text: "Địa Danh ở dòng sau.", bbox: [72, 686, 526, 698], style: { fontSize: 12, bold: false } },
  ]);
  const separate = normalize([
    { id: "list", type: "list", order: 1, text: "- Một dòng ngắn", list_marker: "-", bbox: [88, 700, 250, 712], style: { fontSize: 12, bold: false } },
    { id: "paragraph", type: "paragraph", order: 2, text: "Đoạn văn độc lập.", bbox: [72, 686, 526, 698], style: { fontSize: 12, bold: false } },
  ]);
  expect(merged).toHaveLength(1);
  expect(separate).toHaveLength(2);
});

test("recognizes a numeric hyphen title ending in a colon as a heading", () => {
  const elements = normalize([{ id: "heading-1", type: "heading", order: 1, text: "1- Hoàn cảnh sáng tác:" }]);
  const semantic = new SemanticConverter().convert({
    documentId: "doc", type: "structured_document", parserVersion: "fixture",
    pages: [{ pageNumber: 1, width: 800, height: 1000, elements }],
  });
  expect(semantic[0]).toMatchObject({ content_type: "heading", section_number: "1", section_title: "Hoàn cảnh sáng tác:" });
});

test("preserves physical provenance through logical, semantic and chunk layers", () => {
  const physical: StructuredDocument = {
    documentId: "doc", type: "structured_document", parserVersion: "fixture-physical",
    pages: [{ pageNumber: 4, width: 800, height: 1000, elements: [
      { id: "raw-list", type: "list", order: 1, text: "- Một phong cách uyên bác, tài" },
      { id: "raw-continuation", type: "paragraph", order: 2, text: "hoa, độc đáo." },
    ] }],
  };
  const logical = new StructureNormalizer().normalize(physical);
  const semantic = new SemanticConverter().convert(logical);
  const chunks = chunkBlocks(semantic.map((block) => ({ content: block.text, page_from: block.page, page_to: block.page, element_ids: block.element_ids, content_type: block.content_type })), 700, 100);
  expect(logical.pages[0]?.elements).toHaveLength(1);
  expect(semantic).toHaveLength(1);
  expect(chunks).toHaveLength(1);
  expect(chunks[0]).toMatchObject({ content: "- Một phong cách uyên bác, tài hoa, độc đáo.", element_ids: ["raw-list", "raw-continuation"], page_from: 4, page_to: 4 });
});


test("keeps a complete list item separate from a genuine paragraph", () => {
  const elements = normalize([
    { id: "list-1", type: "list", order: 1, text: "- Đây là một item hoàn chỉnh." },
    { id: "paragraph-1", type: "paragraph", order: 2, text: "Đây là một đoạn văn độc lập." },
  ]);
  expect(elements.map((element) => element.type)).toEqual(["list", "paragraph"]);
});

test("keeps headings as section boundaries", () => {
  const elements = normalize([
    { id: "p-1", type: "paragraph", order: 1, text: "Đoạn trước chưa kết thúc" },
    { id: "h-1", type: "heading", order: 2, text: "b. Sông Đà trữ tình", heading_level: 3 },
    { id: "p-2", type: "paragraph", order: 3, text: "Nội dung mục mới." },
  ]);
  expect(elements).toHaveLength(3);
  expect(elements[1]).toMatchObject({ id: "h-1", type: "heading" });
});

test("uses compatible layout together with text continuity", () => {
  const elements = normalize([
    { id: "line-1", type: "paragraph", order: 1, text: "Nội dung bị ngắt", runs: [{ text: "Nội dung ", bold: true }, { text: "bị ngắt" }], bbox: [50, 800, 500, 812], style: { fontSize: 12, bold: false } },
    { id: "line-2", type: "paragraph", order: 2, text: "giữa hai physical blocks.", runs: [{ text: "giữa hai physical blocks.", italic: true }], bbox: [50, 785, 520, 797], style: { fontSize: 12, bold: false } },
  ]);
  expect(elements).toHaveLength(1);
  expect(elements[0]?.text).toBe("Nội dung bị ngắt giữa hai physical blocks.");
  expect(elements[0]?.runs?.map((run) => run.text).join("")).toBe(elements[0]?.text);
  expect(elements[0]?.runs).toEqual([{ text: "Nội dung ", bold: true }, { text: "bị ngắt " }, { text: "giữa hai physical blocks.", italic: true }]);
});

test("never joins footer and header across page boundaries", () => {
  const document: StructuredDocument = {
    documentId: "doc",
    type: "structured_document",
    parserVersion: "fixture-physical",
    pages: [
      { pageNumber: 1, width: 800, height: 1000, elements: [{ id: "footer", type: "paragraph", order: 1, text: "Chân trang", bbox: [50, 20, 200, 32], style: { fontSize: 12 } }] },
      { pageNumber: 2, width: 800, height: 1000, elements: [{ id: "header", type: "paragraph", order: 1, text: "Đầu trang", bbox: [50, 960, 200, 972], style: { fontSize: 12 } }, { id: "body", type: "paragraph", order: 2, text: "nội dung tiếp.", bbox: [50, 800, 500, 812], style: { fontSize: 12 } }] },
    ],
  };
  const normalized = new StructureNormalizer().normalize(document);
  expect(normalized.pages[0]?.elements[0]?.text).toBe("Chân trang");
  expect(normalized.pages[1]?.elements.map((element) => element.text)).toEqual(["Đầu trang", "nội dung tiếp."]);
  expect(normalized.pages[1]?.elements[0]?.source_element_ids ?? []).not.toContain("footer");
});

test("never merges neighboring text from different detected regions or columns", () => {
  const elements = normalize([
    { id: "left", type: "paragraph", order: 1, text: "Nội dung bên trái chưa hết", bbox: [50, 700, 300, 712], region_id: "left-region", column_index: 1, style: { fontSize: 12 } },
    { id: "right", type: "paragraph", order: 2, text: "tiếp đầu cột phải.", bbox: [450, 700, 700, 712], region_id: "right-region", column_index: 2, style: { fontSize: 12 } },
  ]);
  expect(elements).toHaveLength(2);
});

test("preserves constituent line boxes and IDs when physical lines become one canonical paragraph", () => {
  const elements = normalize([
    { id: "first", type: "paragraph", order: 1, text: "Một câu đang", bbox: [50, 700, 500, 712], line_id: "line-1", region_id: "body", column_index: 1, style: { fontSize: 12 } },
    { id: "second", type: "paragraph", order: 2, text: "tiếp tục.", bbox: [50, 686, 200, 698], line_id: "line-2", region_id: "body", column_index: 1, style: { fontSize: 12 } },
  ]);
  expect(elements[0]).toMatchObject({
    bbox: [50, 686, 500, 712],
    source_bboxes: [[50, 700, 500, 712], [50, 686, 200, 698]],
    source_line_ids: ["line-1", "line-2"],
    region_id: "body",
    column_index: 1,
  });
});
