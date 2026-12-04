const mockPdfItems: Array<Record<string, unknown>> = [];
let mockPdfPageCount = 1;

jest.mock("../../src/domain/processing/DocumentMedia", () => ({
  ...jest.requireActual("../../src/domain/processing/DocumentMedia"),
  createPdfOcrRenderer: jest.fn(() => ({
    renderPage: jest.fn(async () => ({ content: Buffer.from("rendered-page"), mimeType: "image/jpeg" })),
    close: jest.fn(async () => undefined),
  })),
}));

jest.mock("pdf-parse", () => ({
  __esModule: true,
  default: jest.fn(async (_content: Buffer, options: { pagerender: (page: unknown) => Promise<string> }) => {
    const page = {
      getTextContent: async () => ({ items: mockPdfItems }),
      getViewport: (value: number | { scale: number }) => { const scale = typeof value === "number" ? value : value.scale; return { width: 100 * scale, height: 120 * scale }; },
      render: ({ canvasContext }: { canvasContext: { fillRect: (x: number, y: number, width: number, height: number) => void } }) => ({ promise: Promise.resolve(canvasContext.fillRect(0, 0, 100, 120)) }),
    };
    for (let index = 0; index < mockPdfPageCount; index += 1) await options.pagerender(page);
    return { text: "", numpages: mockPdfPageCount };
  }),
}));

import type { DocumentRecord } from "../../src/domain/documents/types";
import { PdfTextExtractor } from "../../src/domain/processing/TextExtractor";
import { createPdfOcrRenderer } from "../../src/domain/processing/DocumentMedia";

afterEach(() => { mockPdfPageCount = 1; jest.restoreAllMocks(); });

test("records safe table-helper timing even when Camelot falls back", async () => {
  mockPdfItems.length = 0;
  const log = jest.fn();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  await new PdfTextExtractor(undefined, { maxPages: 2, minTextCharacters: 40 }, 1000, log).extract({ id: "doc", file_type: "PDF" } as DocumentRecord, Buffer.from("%PDF-mocked"));
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ event: "document_pdf_tables_timing", document_id: "doc", duration_ms: expect.any(Number), table_count: 0 }));
  expect(JSON.stringify(log.mock.calls)).not.toContain("%PDF-mocked");
});

test("preserves source page order when prefetched OCR completes out of order", async () => {
  mockPdfItems.length = 0;
  mockPdfPageCount = 2;
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const completed: string[] = [];
  const recognize = jest.fn(async ({ source }: { source: string }) => {
    if (source === "pdf-page:1") await new Promise((resolve) => setTimeout(resolve, 30));
    completed.push(source);
    return source;
  });
  const progress: number[] = [];
  const result = await new PdfTextExtractor({ recognize }, { maxPages: 2, minTextCharacters: 40, prefetchPages: 2 }).extract({ id: "doc", file_type: "PDF" } as DocumentRecord, Buffer.from("%PDF-mocked"), async (pages) => { progress.push(pages); });
  expect(completed).toEqual(["pdf-page:2", "pdf-page:1"]);
  expect(result.raw_text).toBe("pdf-page:1\n\f\npdf-page:2");
  expect(result.structured_document.pages.map((page) => page.pageNumber)).toEqual([1, 2]);
  expect(progress).toEqual([1, 2]);
  const renderer = jest.mocked(createPdfOcrRenderer).mock.results.at(-1)?.value;
  expect(renderer?.renderPage).toHaveBeenCalledTimes(2);
  expect(renderer?.close).toHaveBeenCalledTimes(1);
});

test("fails extraction and closes the shared renderer when OCR fails", async () => {
  mockPdfItems.length = 0;
  mockPdfPageCount = 2;
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const recognize = jest.fn(async () => { throw new Error("OCR unavailable"); });
  await expect(new PdfTextExtractor({ recognize }, { maxPages: 2, minTextCharacters: 40, prefetchPages: 2 }).extract({ id: "doc", file_type: "PDF" } as DocumentRecord, Buffer.from("%PDF-mocked"))).rejects.toThrow("OCR unavailable");
  expect(jest.mocked(createPdfOcrRenderer).mock.results.at(-1)?.value.close).toHaveBeenCalledTimes(1);
});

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
