import { reconstructPdfLayout, type PdfLayoutTextItem } from "../../src/domain/processing/PdfLayout";

function item(str: string, x: number, y: number, width = str.length * 6, height = 12): PdfLayoutTextItem {
  return { str, x, y, width, height, fontName: "Regular" };
}

test("does not flatten text at the same baseline across two columns", () => {
  const lines = reconstructPdfLayout([
    item("Cột trái một", 50, 700, 100), item("Cột phải một", 450, 700, 100),
    item("Cột trái hai", 50, 680, 100), item("Cột phải hai", 450, 680, 100),
  ], 800, 1);

  expect(lines.map((line) => line.text)).toEqual(["Cột trái một", "Cột trái hai", "Cột phải một", "Cột phải hai"]);
  expect(lines.map((line) => line.columnIndex)).toEqual([1, 1, 2, 2]);
  expect(new Set(lines.map((line) => line.regionId)).size).toBe(2);
  expect(lines.every((line) => line.bbox.length === 4 && line.lineId.startsWith("p1-line-"))).toBe(true);
});

test("uses a spanning centered heading as a region boundary before column reading order", () => {
  const lines = reconstructPdfLayout([
    item("TIÊU ĐỀ", 350, 760, 100, 16),
    item("Trái", 50, 720, 80), item("Phải", 450, 720, 80),
    item("Trái tiếp", 50, 700, 100), item("Phải tiếp", 450, 700, 100),
  ], 800, 2);

  expect(lines.map((line) => line.text)).toEqual(["TIÊU ĐỀ", "Trái", "Trái tiếp", "Phải", "Phải tiếp"]);
  expect(lines[0]).toMatchObject({ columnIndex: 0, alignment: "center" });
});

test("recognizes a right-aligned line inside its column lane", () => {
  const lines = reconstructPdfLayout([
    item("Dòng rộng", 50, 700, 200), item("Cột phải", 450, 700, 150),
    item("Ký tên", 170, 680, 80), item("Nội dung", 450, 680, 150),
  ], 800, 3);
  expect(lines.find((line) => line.text === "Ký tên")?.alignment).toBe("right");
});

test("recognizes a page-centered title when the page has no columns", () => {
  const lines = reconstructPdfLayout([
    item("ĐƠN ĐĂNG KÝ", 350, 740, 100, 16),
    item("Nội dung", 50, 700, 160),
  ], 800, 6);
  expect(lines.find((line) => line.text === "ĐƠN ĐĂNG KÝ")?.alignment).toBe("center");
});

test("detects recurring columns even when their baselines do not line up", () => {
  const lines = reconstructPdfLayout([
    item("Trái một", 50, 720, 100), item("Trái hai", 50, 700, 100),
    item("Phải một", 450, 710, 100), item("Phải hai", 450, 690, 100),
  ], 800, 4);
  expect(lines.map((line) => line.text)).toEqual(["Trái một", "Trái hai", "Phải một", "Phải hai"]);
  expect(lines.map((line) => line.columnIndex)).toEqual([1, 1, 2, 2]);
});

test("keeps repeated multi-zone key-value baselines as table rows", () => {
  const lines = reconstructPdfLayout([
    item("Họ và tên:", 10, 700, 55), item("Nguyễn An", 105, 700, 80), item("Mã SV:", 400, 700, 45), item("001", 485, 700, 30),
    item("Khoa:", 10, 680, 35), item("Công nghệ", 105, 680, 80), item("Lớp:", 400, 680, 30), item("D01", 485, 680, 30),
    item("Ngành:", 10, 660, 40), item("Phần mềm", 105, 660, 80), item("Ngày in:", 400, 660, 50), item("01/01/2026", 485, 660, 70),
  ], 800, 5);

  expect(lines).toHaveLength(3);
  expect(lines.map((line) => line.cells)).toEqual([
    ["Họ và tên:", "Nguyễn An", "Mã SV:", "001"],
    ["Khoa:", "Công nghệ", "Lớp:", "D01"],
    ["Ngành:", "Phần mềm", "Ngày in:", "01/01/2026"],
  ]);
  expect(lines.every((line) => line.cells.length === 4)).toBe(true);
});

test("keeps mixed bold and italic PDF font runs without styling the text content", () => {
  const lines = reconstructPdfLayout([
    { ...item("Đậm", 50, 700, 30), fontName: "Arial-Bold" },
    { ...item("thường", 84, 700, 42), fontName: "Arial-Regular" },
    { ...item("nghiêng", 130, 700, 48), fontName: "Arial-Italic" },
  ], 800, 7);
  expect(lines[0]?.text).toBe("Đậm thường nghiêng");
  expect(lines[0]?.runs).toEqual([
    { text: "Đậm", bold: true, italic: false },
    { text: " thường", bold: false, italic: false },
    { text: " nghiêng", bold: false, italic: true },
  ]);
});
