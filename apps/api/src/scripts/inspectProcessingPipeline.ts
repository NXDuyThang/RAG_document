import fs from "fs/promises";
import path from "path";
import type { DocumentRecord } from "../domain/documents/types";
import { chunkBlocks } from "../domain/processing/Chunker";
import { SemanticConverter } from "../domain/processing/SemanticConverter";
import { StructureNormalizer } from "../domain/processing/StructureNormalizer";
import { TableNormalizer } from "../domain/processing/TableNormalizer";
import { DefaultTextExtractor } from "../domain/processing/TextExtractor";
import type { StructuredDocument } from "../domain/processing/types";

const fileTypes = new Map<string, DocumentRecord["file_type"]>([
  [".pdf", "PDF"], [".docx", "DOCX"], [".doc", "DOC"], [".xlsx", "XLSX"], [".xls", "XLS"], [".txt", "TXT"], [".md", "MD"],
] as const);

function elementText(element: StructuredDocument["pages"][number]["elements"][number]) {
  return element.text || element.rows?.map((row) => row.join(" | ")).join("\n") || "";
}

export async function inspectProcessingPipeline(filePath: string, maxWords = 700, overlapWords = 100) {
  const extension = path.extname(filePath).toLocaleLowerCase("en-US");
  const fileType = fileTypes.get(extension);
  if (!fileType) throw new Error(`Unsupported document extension: ${extension || "(none)"}`);
  if (!Number.isInteger(maxWords) || maxWords < 1 || !Number.isInteger(overlapWords) || overlapWords < 0 || overlapWords >= maxWords) {
    throw new Error("Chunk arguments must satisfy maxWords >= 1 and 0 <= overlapWords < maxWords");
  }
  const content = await fs.readFile(filePath);
  const document = { id: "debug-document", file_type: fileType } as DocumentRecord;
  const extracted = await new DefaultTextExtractor().extract(document, content);
  const logical = fileType === "PDF" ? new StructureNormalizer().normalize(extracted.structured_document) : extracted.structured_document;
  const canonical = new TableNormalizer().normalize(logical, { force: true });
  const semantic = new SemanticConverter().convert(canonical);
  const chunks = chunkBlocks(semantic.map((block) => ({
    content: block.text,
    page_from: block.source_type === "spreadsheet" ? undefined : block.page,
    page_to: block.source_type === "spreadsheet" ? undefined : block.page,
    source_location: block.source_location,
    heading_path: block.heading_path,
    section_number: block.section_number,
    section_title: block.section_title,
    element_ids: block.element_ids,
    content_type: block.content_type,
    source_type: block.source_type,
    sheet_name: block.sheet_name,
    range: block.range,
    row_from: block.row_from,
    row_to: block.row_to,
    column_from: block.column_from,
    column_to: block.column_to,
    table_id: block.table_id,
    source_row_ids: block.source_row_ids,
  })), maxWords, overlapWords);

  return {
    file: path.resolve(filePath),
    raw_text: extracted.raw_text,
    physical_elements: extracted.structured_document.pages.flatMap((page) => page.elements.map((element) => ({ page: page.pageNumber, id: element.id, type: element.type, text: elementText(element), bbox: element.bbox }))),
    logical_elements: canonical.pages.flatMap((page) => page.elements.map((element) => ({ page: page.pageNumber, id: element.id, source_element_ids: element.source_element_ids, type: element.type, text: elementText(element), normalization_status: element.normalization_status }))),
    semantic_blocks: semantic,
    chunks,
  };
}

async function main() {
  const [, , filePath, maxWordsValue, overlapWordsValue] = process.argv;
  if (!filePath) throw new Error("Usage: npm run inspect:pipeline -- <file> [maxWords] [overlapWords]");
  const maxWords = maxWordsValue === undefined ? 700 : Number(maxWordsValue);
  const overlapWords = overlapWordsValue === undefined ? 100 : Number(overlapWordsValue);
  process.stdout.write(`${JSON.stringify(await inspectProcessingPipeline(filePath, maxWords, overlapWords), null, 2)}\n`);
}

if (require.main === module) main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Pipeline inspection failed"}\n`);
  process.exitCode = 1;
});
