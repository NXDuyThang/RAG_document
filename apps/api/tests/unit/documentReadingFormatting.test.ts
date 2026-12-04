import { extractDocxParagraphFormatting } from "../../src/domain/processing/SourceFormatting";
import { readingDocumentFixture } from "../helpers/readingDocumentFixture";
import JSZip from "jszip";

test("recovers Word signature positioning from source tab stops without changing text or canonical data", async () => {
  const f = await readingDocumentFixture(), original = JSON.stringify(f.structured);
  const result = await f.service.readingDocument(f.document.id, f.actor, f.structured);
  expect(result.pages[0]?.elements[1]?.style).toMatchObject({ alignment: "right", firstLineIndent: 0, indentLeft: 0 });
  expect(result.pages[0]?.elements.map(e => [e.id, e.text])).toEqual(f.structured.pages[0]?.elements.map(e => [e.id, e.text]));
  expect(JSON.stringify(f.structured)).toBe(original);
  await f.service.readingDocument(f.document.id, f.actor, f.structured);
  expect(f.storage.read).toHaveBeenCalledTimes(1);
});
test.each(["missing", "corrupt"])("keeps the stored reader available when source formatting is %s", async (reason) => {
  const f = await readingDocumentFixture();
  if (reason === "missing") f.storage.read.mockRejectedValue(new Error("Missing original"));
  else f.storage.read.mockResolvedValue(Buffer.from("invalid zip"));
  expect(await f.service.readingDocument(f.document.id, f.actor, f.structured)).toEqual(f.structured);
});
test("does not override deliberately edited content formatting", async () => {
  const f = await readingDocumentFixture(); f.structured.revision = 1;
  expect(await f.service.readingDocument(f.document.id, f.actor, f.structured)).toBe(f.structured);
  expect(f.storage.read).not.toHaveBeenCalled();
});
test.each(["missing", "denied", "revoked"])("checks permission before returning source formatting: %s", async reason => {
  const f = await readingDocumentFixture();
  if (reason === "missing") f.repo.findById.mockResolvedValue(null);
  if (reason === "denied") f.actor.role = "USER";
  if (reason === "revoked") f.storage.read.mockImplementation(async () => { f.actor.token_version += 1; return Buffer.from("invalid zip"); });
  await expect(f.service.readingDocument(f.document.id, f.actor, f.structured)).rejects.toMatchObject({ statusCode: reason === "revoked" ? 403 : 404 });
  if (reason !== "revoked") expect(f.storage.read).not.toHaveBeenCalled();
});
test("source tab recovery uses only leading tabs, not a tab after body text", async () => {
  const f = await readingDocumentFixture();
  const formats = await extractDocxParagraphFormatting(await f.storage.read());
  expect(formats.find(item => item.text === "Người hướng dẫn")?.style?.alignment).toBe("right");
  expect(formats[0]?.style?.alignment).toBeUndefined();
  const zip = new JSZip();
  zip.file("word/document.xml", '<w:document><w:body><w:p><w:pPr><w:tabs><w:tab w:val="center" w:pos="7088"/></w:tabs></w:pPr><w:r><w:t>Nội dung</w:t><w:tab/><w:t>tiếp tục.</w:t></w:r></w:p></w:body></w:document>');
  expect((await extractDocxParagraphFormatting(await zip.generateAsync({ type: "nodebuffer" })))[0]?.style?.alignment).toBeUndefined();
});
