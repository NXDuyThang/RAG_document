import JSZip from "jszip";
import { decodeDocxMediaRef, encodeDocxMediaRef, extractDocxImages, readDocumentMedia, renderPdfPageData } from "../../src/domain/processing/DocumentMedia";
import { DocxTextExtractor, DefaultTextExtractor, PdfTextExtractor, inlineImagesFromHtml } from "../../src/domain/processing/TextExtractor";
import { OllamaOcrProvider, normalizeOcrText } from "../../src/infrastructure/ollama/OcrProvider";
import { SemanticConverter } from "../../src/domain/processing/SemanticConverter";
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

  it("retains an embedded DOCX image without OCR while preserving native text", async () => {
    const recognize = jest.fn().mockResolvedValue("Không được lập chỉ mục từ ảnh");
    const extractor = new DefaultTextExtractor(new PdfTextExtractor({ recognize }));
    const result = await extractor.extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage());
    expect(recognize).not.toHaveBeenCalled();
    expect(result.structured_document.pages[0]?.elements).toEqual(expect.arrayContaining([expect.objectContaining({ type: "image", text: "", media_type: "image/png", ocr_applied: false, media_ref: expect.stringMatching(/^docx-/u) })]));
    expect(result.raw_text).toContain("Ảnh minh họa");
    expect(result.raw_text).not.toContain("Không được lập chỉ mục");
    expect(new SemanticConverter().convert(result.structured_document).every(chunk => chunk.content_type !== "image")).toBe(true);
  });

  it("keeps all 25 images and duplicate placements in source order without OCR calls", async () => {
    const progress = jest.fn(async () => undefined);
    const result = await new DocxTextExtractor().extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage(25, true, true), progress);
    const images = result.structured_document.pages[0]!.elements.filter(element => element.type === "image");
    expect(images).toHaveLength(26);
    expect(images.map(image => image.media_ref)).toEqual([...Array.from({length:25},(_,index)=>encodeDocxMediaRef('word/media/image'+(index+1)+'.png')),encodeDocxMediaRef('word/media/image1.png')]);
    expect(images.every(image => image.text === "" && !image.ocr_applied)).toBe(true);
    expect(progress).toHaveBeenLastCalledWith(26, 26);
    expect(result.ocrIssues).toBeUndefined();
  });

  it("embedded images cannot fail processing because an external OCR provider is unavailable", async () => {
    const network = jest.spyOn(global, "fetch").mockRejectedValue(new Error("OCR quota exhausted"));
    const result = await new DocxTextExtractor().extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage(2));
    expect(network).not.toHaveBeenCalled();
    expect(result.blocks.length).toBeGreaterThan(0);
    expect(result.ocrIssues).toBeUndefined();
  });

  it("extracts image-only DOCX placements without manufacturing searchable text", async () => {
    const result = await new DocxTextExtractor().extract({ id: "doc", file_type: "DOCX" } as DocumentRecord, await docxWithImage(2, false));
    expect(result.structured_document.pages[0]!.elements.filter(e => e.type === "image")).toHaveLength(2);
    expect(result.raw_text.trim()).toBe("");
    expect(result.blocks).toEqual([]);
  });

  it("reindexing ignores legacy OCR on DOCX media but retains PDF scan page text", () => {
    const result = new SemanticConverter().convert({documentId:"doc",type:"structured_document",parserVersion:"fixture",pages:[{pageNumber:1,width:800,height:1000,elements:[
      {id:"word-image",type:"image",order:1,text:"Legacy OCR must not enter RAG",media_ref:encodeDocxMediaRef("word/media/image1.png"),ocr_applied:true},
      {id:"native",type:"paragraph",order:2,text:"Văn bản gốc trong tài liệu"},
      {id:"pdf-image",type:"image",order:3,text:"Nội dung PDF scan được OCR",media_ref:"pdf-page-1",ocr_applied:true},
    ]}]});
    expect(result.map(chunk=>chunk.text)).toEqual(["Văn bản gốc trong tài liệu","Nội dung PDF scan được OCR"]);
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
