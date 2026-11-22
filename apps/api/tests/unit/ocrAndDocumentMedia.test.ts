import JSZip from "jszip";
import { decodeDocxMediaRef, encodeDocxMediaRef, extractDocxImages, readDocumentMedia, renderPdfPageData } from "../../src/domain/processing/DocumentMedia";
import { DocxTextExtractor, inlineImagesFromHtml } from "../../src/domain/processing/TextExtractor";
import { OllamaOcrProvider, OcrProviderError, normalizeOcrText } from "../../src/infrastructure/ollama/OcrProvider";
import type { DocumentRecord } from "../../src/domain/documents/types";

const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=", "base64");

async function docxWithImage(imageCount = 1, includeText = true, repeatFirstImage = false) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  const imageNumbers = Array.from({ length: imageCount }, (_, index) => index + 1);
  const relations = imageNumbers.map((number) => `<Relationship Id="rIdImage${number}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${number}.png"/>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations.join("")}</Relationships>`);
  for (const number of imageNumbers) zip.file(`word/media/image${number}.png`, number === 1 ? pixel : Buffer.concat([pixel, Buffer.from([number])]));
  const references = repeatFirstImage ? [...imageNumbers, 1] : imageNumbers;
  const drawings = references.map((number, index) => `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="9525" cy="9525"/><wp:docPr id="${index + 1}" name="Ảnh" descr="Sơ đồ"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="rIdImage${number}"/></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
  const paragraph = includeText ? "<w:p><w:r><w:t>Ảnh minh họa</w:t></w:r></w:p>" : "";
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${paragraph}${drawings.join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("basic OCR and document media", () => {
  afterEach(() => jest.restoreAllMocks());

  it("limits inference requests across callers and releases capacity after failure", async () => {
    let release!: (response: Response) => void;
    const first = new Promise<Response>((resolve) => { release = resolve; });
    const fetchMock = jest.spyOn(global, "fetch").mockReturnValueOnce(first).mockResolvedValue({ ok: true, json: async () => ({ message: { content: "second" } }) } as Response);
    const provider = new OllamaOcrProvider("http://ollama.test", "vision", 1000, 1, 5242880, 4096, { concurrency: 1 });
    const input = { content: pixel, mimeType: "image/png", source: "fixture" };
    const failed = provider.recognize(input).catch(() => "failed");
    const next = provider.recognize(input);
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release({ ok: false, status: 400 } as Response);
    expect(await failed).toBe("failed");
    expect(await next).toBe("second");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("passes explicit CPU/GPU controls and rejects truncated OCR output without retrying", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, json: async () => ({ done_reason: "length", message: { content: "partial" } }) } as Response);
    const provider = new OllamaOcrProvider("http://ollama.test", "vision", 1000, 2, 5242880, 4096, { numThreads: 6, gpuLayers: 0, keepAliveSeconds: 60 });
    await expect(provider.recognize({ content: pixel, mimeType: "image/png", source: "fixture" })).rejects.toThrow("incomplete");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({ keep_alive: 60, options: { num_ctx: 4096, num_thread: 6, num_gpu: 0 } });
  });

  it("calls Ollama vision without asking it to rewrite recognized text", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, json: async () => ({ message: { content: "  Tiếng   Việt\r\nDòng 2  " } }) } as Response);
    const text = await new OllamaOcrProvider("http://ollama.test", "vision-model", 1000, 1).recognize({ content: pixel, mimeType: "image/png", source: "fixture" });
    expect(text).toBe("Tiếng Việt\nDòng 2");
    const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(request).toMatchObject({ model: "vision-model", stream: false, messages: [{ role: "user", images: [pixel.toString("base64")] }] });
    expect(request.messages[0].content).toContain("Do not summarize");
  });

  it("does not retry invalid OCR responses or send oversized images", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 400 } as Response);
    const provider = new OllamaOcrProvider("http://ollama.test", "vision-model", 1000, 3, pixel.length);
    await expect(provider.recognize({ content: pixel, mimeType: "image/png", source: "fixture" })).rejects.toThrow("Ollama OCR returned 400");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(provider.recognize({ content: Buffer.concat([pixel, Buffer.from([0])]), mimeType: "image/png", source: "large" })).rejects.toThrow("OCR image size is invalid");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("normalizes OCR text deterministically", () => {
    expect(normalizeOcrText(" A   B\r\n\r\n\r\nC ")).toBe("A B\n\nC");
  });

  it("rejects non-image MIME types before sending data to Ollama", async () => {
    const fetchMock = jest.spyOn(global, "fetch");
    await expect(new OllamaOcrProvider("http://ollama.test", "vision", 1000).recognize({ content: pixel, mimeType: "text/html", source: "fixture" })).rejects.toThrow("OCR image type is invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("extracts safe DOCX media references and rejects traversal", async () => {
    const content = await docxWithImage();
    const images = await extractDocxImages(content);
    expect(images).toHaveLength(1);
    expect(decodeDocxMediaRef(images[0]!.ref)).toBe("word/media/image1.png");
    expect(decodeDocxMediaRef(encodeDocxMediaRef("../../secret"))).toBeNull();
    await expect(readDocumentMedia("DOCX", content, images[0]!.ref)).resolves.toMatchObject({ content: pixel, mimeType: "image/png" });
  });

  it("retains an embedded DOCX image and indexes its OCR text", async () => {
    const recognize = jest.fn().mockResolvedValue("Mã hồ sơ OCR-01");
    const result = await new DocxTextExtractor({ recognize }).extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage());
    expect(recognize).toHaveBeenCalledWith(expect.objectContaining({ content: pixel, mimeType: "image/png", source: "word/media/image1.png" }));
    expect(result.structured_document.pages[0]?.elements).toEqual(expect.arrayContaining([expect.objectContaining({ type: "image", text: "Mã hồ sơ OCR-01", media_type: "image/png", ocr_applied: true, media_ref: expect.stringMatching(/^docx-/u) })]));
  });

  it("keeps text, original image order and later OCR after one failed image in a 25-image DOCX", async () => {
    const recognize = jest.fn().mockResolvedValueOnce("Ảnh đầu").mockRejectedValueOnce(new Error("provider body")).mockResolvedValue("Ảnh còn lại");
    const progress = jest.fn(async () => undefined);
    const result = await new DocxTextExtractor({ recognize }).extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage(25, true, true), progress);
    expect(recognize).toHaveBeenCalledTimes(25);
    expect(progress).toHaveBeenLastCalledWith(25, 25);
    const [first, failed, later, ...rest] = result.structured_document.pages[0]!.elements.filter((element) => element.type === "image");
    expect(first).toMatchObject({ text: "Ảnh đầu", ocr_applied: true });
    expect(failed).toMatchObject({ text: "", ocr_applied: false, media_ref: encodeDocxMediaRef("word/media/image2.png") });
    expect(later).toMatchObject({ text: "Ảnh còn lại", ocr_applied: true });
    expect(rest.at(-1)).toMatchObject({ text: "Ảnh đầu", ocr_applied: true, media_ref: first?.media_ref });
    expect(result.raw_text).toContain("Ảnh minh họa");
    expect(result.ocrIssues).toEqual({ failedImages: 1, skippedImages: 0, errorCodes: ["OCR_IMAGE_FAILED"] });
  });

  it("preserves image placements and stops making calls after Gemini has exhausted its quota", async () => {
    const recognize = jest.fn().mockResolvedValueOnce("Đọc được").mockRejectedValue(new OcrProviderError("OCR_RATE_LIMITED", "quota", true));
    const result = await new DocxTextExtractor({ recognize }).extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage(25));
    expect(recognize).toHaveBeenCalledTimes(2);
    const images = result.structured_document.pages[0]!.elements.filter((element) => element.type === "image");
    expect(images).toHaveLength(25);
    expect(images.filter((image) => image.ocr_applied)).toHaveLength(1);
    expect(result.ocrIssues).toEqual({ failedImages: 1, skippedImages: 23, errorCodes: ["OCR_RATE_LIMITED"] });
  });

  it("fails a DOCX with only images and no searchable text using a safe, retryable diagnostic", async () => {
    const recognize = jest.fn().mockRejectedValue(new OcrProviderError("OCR_RATE_LIMITED", "provider details", true));
    await expect(new DocxTextExtractor({ recognize }).extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage(2, false)))
      .rejects.toMatchObject({ code: "OCR_RATE_LIMITED", message: "Dịch vụ OCR đã chạm giới hạn. Hãy thử xử lý lại sau." });
    expect(recognize).toHaveBeenCalledTimes(1);
  });

  it("parses only valid inline image data and renders a PDF page for OCR", async () => {
    expect(inlineImagesFromHtml(`<img alt="Mẫu" src="data:image/png;base64,${pixel.toString("base64")}">`)).toEqual([{ alt: "Mẫu", content: pixel, mimeType: "image/png" }]);
    const page = {
      getViewport: () => ({ width: 10, height: 12 }),
      render: ({ canvasContext }: { canvasContext: { fillRect: (x: number, y: number, width: number, height: number) => void } }) => ({ promise: Promise.resolve(canvasContext.fillRect(0, 0, 10, 12)) }),
    };
    const rendered = await renderPdfPageData(page, 1);
    expect(rendered.mimeType).toBe("image/jpeg");
    expect(rendered.content.subarray(0, 2).toString("hex")).toBe("ffd8");
  });

});
