import { createCanvas } from "@napi-rs/canvas";
import JSZip from "jszip";

const docxPrefix = "docx-";
const pdfPagePattern = /^pdf-page-(\d{1,6})$/u;

const imageTypes: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff",
};

export interface ExtractedDocumentImage {
  ref: string;
  path: string;
  mimeType: string;
  content: Buffer;
}

export function encodeDocxMediaRef(mediaPath: string): string {
  return `${docxPrefix}${Buffer.from(mediaPath, "utf8").toString("base64url")}`;
}

export function decodeDocxMediaRef(mediaRef: string): string | null {
  if (!mediaRef.startsWith(docxPrefix)) return null;
  try {
    const decoded = Buffer.from(mediaRef.slice(docxPrefix.length), "base64url").toString("utf8");
    return /^word\/media\/[A-Za-z0-9_.-]+$/u.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

export async function extractDocxImages(content: Buffer): Promise<ExtractedDocumentImage[]> {
  const archive = await JSZip.loadAsync(content);
  const paths = Object.keys(archive.files).filter((entry) => /^word\/media\/[A-Za-z0-9_.-]+$/u.test(entry)).sort();
  const images: ExtractedDocumentImage[] = [];
  for (const mediaPath of paths) {
    const extension = mediaPath.split(".").at(-1)?.toLowerCase() ?? "";
    const mimeType = imageTypes[extension];
    const file = archive.file(mediaPath);
    if (!mimeType || !file) continue;
    images.push({ ref: encodeDocxMediaRef(mediaPath), path: mediaPath, mimeType, content: await file.async("nodebuffer") });
  }
  return images;
}

export async function renderPdfPageData(page: any, scale = 1.5): Promise<{ content: Buffer; mimeType: "image/jpeg" }> {
  let baseViewport = page.getViewport({ scale: 1 });
  if (!Number.isFinite(baseViewport?.width) || !Number.isFinite(baseViewport?.height)) baseViewport = page.getViewport(1);
  if (!Number.isFinite(baseViewport?.width) || !Number.isFinite(baseViewport?.height) || baseViewport.width <= 0 || baseViewport.height <= 0) throw new Error("Invalid PDF page geometry");
  const safeScale = Math.max(0.1, Math.min(scale, 2200 / Math.max(baseViewport.width, baseViewport.height), Math.sqrt(4_000_000 / (baseViewport.width * baseViewport.height))));
  let viewport = page.getViewport({ scale: safeScale });
  if (!Number.isFinite(viewport?.width) || !Number.isFinite(viewport?.height)) viewport = page.getViewport(safeScale);
  const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
  const context = canvas.getContext("2d");
  await page.render({ canvasContext: context, viewport, canvas }).promise;
  return { content: canvas.toBuffer("image/jpeg", 82), mimeType: "image/jpeg" };
}

export async function readDocumentMedia(fileType: string, content: Buffer, mediaRef: string): Promise<{ content: Buffer; mimeType: string } | null> {
  const docxPath = decodeDocxMediaRef(mediaRef);
  if (fileType === "DOCX" && docxPath) {
    const archive = await JSZip.loadAsync(content);
    const file = archive.file(docxPath);
    const extension = docxPath.split(".").at(-1)?.toLowerCase() ?? "";
    const mimeType = imageTypes[extension];
    return file && mimeType ? { content: await file.async("nodebuffer"), mimeType } : null;
  }
  const pdfPage = pdfPagePattern.exec(mediaRef);
  if (fileType === "PDF" && pdfPage) {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({ data: new Uint8Array(content), useSystemFonts: true });
    const pdf = await task.promise;
    try {
      const pageNumber = Number(pdfPage[1]);
      if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) return null;
      return await renderPdfPageData(await pdf.getPage(pageNumber));
    } finally {
      await pdf.destroy();
    }
  }
  return null;
}
