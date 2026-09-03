const mockPdfItems: Array<Record<string, unknown>> = [];

jest.mock("pdf-parse", () => ({
  __esModule: true,
  default: jest.fn(async (_content: Buffer, options: { pagerender: (page: unknown) => Promise<string> }) => {
    const page = {
      getTextContent: async () => ({ items: mockPdfItems }),
      getViewport: (value: number | { scale: number }) => { const scale = typeof value === "number" ? value : value.scale; return { width: 100 * scale, height: 120 * scale }; },
      render: ({ canvasContext }: { canvasContext: { fillRect: (x: number, y: number, width: number, height: number) => void } }) => ({ promise: Promise.resolve(canvasContext.fillRect(0, 0, 100, 120)) }),
    };
    await options.pagerender(page);
    return { text: "", numpages: 1 };
  }),
}));

import type { DocumentRecord } from "../../src/domain/documents/types";
import { PdfTextExtractor } from "../../src/domain/processing/TextExtractor";

test("uses OCR for a scanned PDF page and retains its media reference", async () => {
  mockPdfItems.length = 0;
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const recognize = jest.fn().mockResolvedValue("Văn bản từ trang scan");
  const result = await new PdfTextExtractor({ recognize }, { maxPages: 2, minTextCharacters: 40 }).extract({ id: "doc", file_type: "PDF" } as DocumentRecord, Buffer.from("%PDF-mocked"));
  expect(recognize).toHaveBeenCalledWith(expect.objectContaining({ mimeType: "image/jpeg", source: "pdf-page:1" }));
  expect(result.raw_text).toContain("Văn bản từ trang scan");
  expect(result.structured_document.pages[0]?.elements).toEqual(expect.arrayContaining([expect.objectContaining({ type: "image", text: "Văn bản từ trang scan", media_ref: "pdf-page-1", ocr_applied: true })]));
});

test("does not OCR a PDF page that already has enough extractable text", async () => {
  mockPdfItems.splice(0, mockPdfItems.length, { str: "Đây là lớp văn bản đủ dài nên không cần gọi OCR cho trang PDF này.", transform: [1, 0, 0, 1, 10, 80], width: 70, height: 10, fontName: "Regular", hasEOL: true });
  const recognize = jest.fn();
  const result = await new PdfTextExtractor({ recognize }, { maxPages: 2, minTextCharacters: 40 }).extract({ id: "doc", file_type: "PDF" } as DocumentRecord, Buffer.from("%PDF-mocked"));
  expect(recognize).not.toHaveBeenCalled();
  expect(result.structured_document.pages[0]?.elements.some((element) => element.ocr_applied)).toBe(false);
});
