import { DocumentPreviewService } from "../../src/domain/documents/DocumentPreviewService";
import { readingDocumentFixture } from "../helpers/readingDocumentFixture";

async function fixture() {
  const f = await readingDocumentFixture();
  const converter = { convert: jest.fn(async () => Buffer.from("%PDF-1.7 presentation")) };
  return { ...f, converter, preview: new DocumentPreviewService(f.service, converter) };
}
test("deduplicates concurrent/repeated rendition requests and checks ACL on every cache hit", async () => {
  const f = await fixture();
  const results = await Promise.all([f.preview.render(f.document.id, f.actor), f.preview.render(f.document.id, f.actor)]);
  expect(results[0].content).toEqual(results[1].content); expect(f.converter.convert).toHaveBeenCalledTimes(1); expect(f.storage.read).toHaveBeenCalledTimes(1);
  f.actor.role = "USER";
  await expect(f.preview.render(f.document.id, f.actor)).rejects.toMatchObject({ statusCode: 404 });
});
test("source checksum changes invalidate the cached rendition", async () => {
  const f = await fixture(); await f.preview.render(f.document.id, f.actor);
  f.document.checksum_sha256 = "updated-source";
  await f.preview.render(f.document.id, f.actor); expect(f.converter.convert).toHaveBeenCalledTimes(2);
});
test("failed conversions can be retried and no failed entry is kept", async () => {
  const f = await fixture(); f.converter.convert.mockRejectedValueOnce(new Error("conversion failed"));
  await expect(f.preview.render(f.document.id, f.actor)).rejects.toThrow();
  await expect(f.preview.render(f.document.id, f.actor)).resolves.toHaveProperty("content");
  expect(f.converter.convert).toHaveBeenCalledTimes(2);
});
test.each(["PDF", "DOC", "DOCX", "XLS", "XLSX"] as const)("uses generic source handling for %s rather than document titles", async fileType => {
  const f = await fixture(); f.document.file_type = fileType;
  const result = await f.preview.render(f.document.id, f.actor);
  if (fileType === "PDF") { expect(f.converter.convert).not.toHaveBeenCalled(); expect(result.content).toEqual(await f.storage.read.mock.results[0]!.value); }
  else expect(f.converter.convert).toHaveBeenCalledWith(expect.any(Buffer), fileType);
});
test("does not return bytes when the token is revoked during conversion", async () => {
  const f = await fixture();
  f.converter.convert.mockImplementation(async () => { f.actor.token_version += 1; return Buffer.from("%PDF-1.7"); });
  await expect(f.preview.render(f.document.id, f.actor)).rejects.toMatchObject({ statusCode: 403 });
});
test("does not return bytes when source/status changes during conversion", async () => {
  const f = await fixture();
  f.converter.convert.mockImplementation(async () => { f.document.status = "PROCESSING"; return Buffer.from("%PDF-1.7"); });
  await expect(f.preview.render(f.document.id, f.actor)).rejects.toMatchObject({ statusCode: 409 });
});
