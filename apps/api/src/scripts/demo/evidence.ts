import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import JSZip from "jszip";
import { z } from "zod";
import { readText, type Row } from "./manifest";

const required = z.string().trim().min(1);
const timestamp = required.refine(v => Number.isFinite(Date.parse(v)));
const file = z.object({
  file_name: required, format: z.enum(["PDF", "DOC", "DOCX", "XLS", "XLSX"]),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i), size_bytes: z.number().int().positive()
});
const provenance = z.object({
  dataset_id: required, source_page_url: z.httpUrl(), downloaded_at: timestamp,
  source_download_url: z.httpUrl().nullable(), source_attachment_label: required.nullable(),
  original: file, ingest: file,
  conversion: z.discriminatedUnion("required", [
    z.object({ required: z.literal(true), tool: required, tool_version: required, converted_at: timestamp }),
    z.object({ required: z.literal(false) })
  ]),
  validation: z.object({ checked_by: required, checked_at: timestamp, result: z.literal("VERIFIED") })
});

function regularFile(root: string, ...parts: string[]) {
  let path = root;
  for (const part of parts) {
    if (!part || /[\\/:*?"<>|]/.test(part) || /[. ]$/.test(part)) throw new Error();
    path = join(path, part);
    if (lstatSync(path).isSymbolicLink()) throw new Error();
  }
  if (!lstatSync(path).isFile()) throw new Error();
  return path;
}

async function matchesFormat(bytes: Buffer, format: string) {
  if (format === "PDF") return bytes.subarray(0, 5).toString() === "%PDF-" &&
    bytes.includes("%%EOF") && !bytes.includes("/Encrypt");
  if (format === "DOC" || format === "XLS") {
    return bytes.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1" &&
      bytes.includes(Buffer.from(format === "DOC" ? "WordDocument" : "Workbook", "utf16le"));
  }
  if (bytes.readUInt32LE() !== 0x04034b50) return false;
  const zip = await JSZip.loadAsync(bytes);
  const types = await zip.file("[Content_Types].xml")?.async("string");
  const word = format === "DOCX";
  return Boolean(zip.file(word ? "word/document.xml" : "xl/workbook.xml") &&
    types?.includes(word ? "wordprocessingml.document.main+xml" : "spreadsheetml.sheet.main+xml") &&
    !/macroEnabled/i.test(types) && !zip.file(/vbaProject\.bin|EncryptedPackage/i).length);
}

export async function checkEvidence(root: string, row: Row, label: string, errors: string[]) {
  let meta;
  try {
    meta = provenance.parse(JSON.parse(readText(regularFile(root, row.dataset_id + ".provenance.json"))));
    if (meta.dataset_id !== row.dataset_id || meta.source_page_url !== row.source_page_url ||
        (!meta.conversion.required && meta.original.sha256 !== meta.ingest.sha256)) throw new Error();
  } catch {
    errors.push(label + ": missing or invalid provenance");
    return;
  }
  for (const kind of ["original", "ingest"] as const) {
    try {
      const info = meta[kind];
      const bytes = readFileSync(regularFile(root, "files", kind, info.file_name));
      if (info.file_name !== row[kind + "_file_name"] || info.format !== row[kind + "_format"] ||
          extname(info.file_name).toUpperCase() !== "." + info.format ||
          info.size_bytes !== bytes.length || info.sha256 !== row[kind + "_sha256"] ||
          createHash("sha256").update(bytes).digest("hex") !== info.sha256.toLowerCase() ||
          !(await matchesFormat(bytes, info.format))) throw new Error();
    } catch {
      errors.push(label + ": " + kind + " file, checksum or format mismatch");
    }
  }
}
