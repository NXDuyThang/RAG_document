import JSZip from "jszip";
import { PassThrough } from "node:stream";
import type { DocumentRecord } from "./types";

const namedEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function xmlText(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/giu, (entity, name: string) => {
    if (!name.startsWith("#")) return namedEntities[name] ?? entity;
    const hex = name.startsWith("#x");
    const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

async function officeAuthor(content: Buffer) {
  const archive = await JSZip.loadAsync(content);
  const core = archive.file("docProps/core.xml");
  if (!core) return undefined;
  const source = core.nodeStream();
  const stream = new PassThrough();
  source.once("error", error => stream.destroy(error));
  source.pipe(stream);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const part of stream) {
    const bytes = Buffer.from(part);
    size += bytes.length;
    if (size > 64 * 1024) { source.unpipe(stream); source.pause(); return undefined; }
    chunks.push(bytes);
  }
  const xml = Buffer.concat(chunks).toString("utf8").replace(/<!--[\s\S]*?-->/gu, "");
  const prefix = /xmlns:([\w.-]+)\s*=\s*["']http:\/\/purl\.org\/dc\/elements\/1\.1\/["']/u.exec(xml)?.[1];
  if (!prefix) return undefined;
  for (const creator of xml.matchAll(/<([\w.-]+):creator\b[^>]*>([^<]*)<\/\1:creator\s*>/gu)) {
    if (creator[1] === prefix) return xmlText(creator[2] ?? "");
  }
  return undefined;
}

async function pdfAuthor(content: Buffer) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(content), stopAtErrors: true });
  try {
    const pdf = await task.promise;
    const { info, metadata } = await pdf.getMetadata();
    const author: unknown = (info as { Author?: unknown }).Author;
    const creator: unknown = metadata?.get("dc:creator");
    return typeof author === "string" && author.trim() ? author : Array.isArray(creator) ? creator.filter((item): item is string => typeof item === "string").join(", ") : creator;
  } finally { await task.destroy(); }
}

export async function fileAuthor(type: DocumentRecord["file_type"], content: Buffer): Promise<string | null> {
  try {
    const author = type === "PDF" ? await pdfAuthor(content) : type === "DOCX" || type === "XLSX" ? await officeAuthor(content) : null;
    return typeof author === "string" ? author.normalize("NFC").replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, 300) || null : null;
  } catch { return null; }
}
