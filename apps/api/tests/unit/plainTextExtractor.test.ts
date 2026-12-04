import { decodePlainText, PlainTextExtractor } from "../../src/domain/processing/PlainTextExtractor";
import { DefaultTextExtractor } from "../../src/domain/processing/TextExtractor";
import { chunkBlocks } from "../../src/domain/processing/Chunker";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { buildReadingElements } from "../../../web/src/components/documentReadingLayout";

test.each(["TXT", "MD"] as const)("extracts %s to canonical blocks/chunks without invoking Office, OCR or HTML", async file_type => {
  const record = { id: "64c000000000000000000001", file_type } as DocumentRecord;
  const text = "# Tiêu đề\r\n\r\nMột câu\r\nở dòng kế tiếp.\r\n\r\n<script>alert(1)</script>";
  const result = await new DefaultTextExtractor().extract(record, Buffer.from(text));
  expect(result.raw_text).toBe(text.replace(/\r\n/g, "\n")); expect(result.blocks.length).toBe(3);
  const blocks = buildReadingElements(result.structured_document.pages, file_type);
  expect(blocks[1]?.text).toBe("Một câu\nở dòng kế tiếp.");
  expect(result.structured_document.pages[0]?.elements[0]?.type).toBe(file_type === "MD" ? "heading" : "paragraph");
  expect(chunkBlocks(result.blocks, 100, 10).some(block => block.content.includes("dòng kế tiếp"))).toBe(true);
  expect(blocks.at(-1)?.text).toBe("<script>alert(1)</script>");
});
test("accepts UTF-8 BOM and rejects binary, UTF-16 and malformed UTF-8", () => {
  expect(decodePlainText(Buffer.from("\ufeffTiếng Việt"))).toBe("Tiếng Việt");
  for (const content of [Buffer.from([0xff, 0xfe]), Buffer.from([0xc3, 0x28]), Buffer.from("a\0b")]) expect(() => decodePlainText(content)).toThrow();
});
test("empty and invalid input fail without exposing file contents", async () => {
  const document = { id: "test", file_type: "TXT" } as DocumentRecord;
  await expect(new PlainTextExtractor().extract(document, Buffer.from(" \n "))).rejects.toMatchObject({ code: "EMPTY_TEXT" });
  await expect(new PlainTextExtractor().extract(document, Buffer.from([0xff]))).rejects.toMatchObject({ code: "INVALID_TEXT_ENCODING" });
});
