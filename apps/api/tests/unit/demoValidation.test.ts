import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import JSZip from "jszip";
import { parseCsv, table } from "../../src/scripts/demo/manifest";
import { validateDemo } from "../../src/scripts/demo/validateDemo";

const source = resolve(__dirname, "../../../../data/demo");
let root: string;
function replace(file: string, from: string, to: string) {
  const path = join(root, file);
  writeFileSync(path, readFileSync(path, "utf8").replaceAll(from, to));
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "f09-"));
  for (const file of ["documents", "document_relations", "permission_matrix", "rag_questions"])
    copyFileSync(join(source, file + ".csv"), join(root, file + ".csv"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("CSV supports escaped quotes, commas, line breaks and rejects malformed input", () => {
  expect(parseCsv('a,"b,""c""\nd"\r\n')).toEqual([["a", 'b,"c"\nd']]);
  for (const text of ['a,"b', '"a"b', 'a"b']) expect(() => parseCsv(text)).toThrow();
});

test("verified fixture is repeatable and modified or missing evidence fails", async () => {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("word/document.xml", "<document/>");
  const bytes = await zip.generateAsync({ type: "nodebuffer" });
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const date = "2026-12-14T00:00:00Z";
  for (const kind of ["original", "ingest"]) mkdirSync(join(root, "files", kind), { recursive: true });
  const rows = table(root, "documents", []);
  const header = readFileSync(join(root, "documents.csv"), "utf8").split(/\r?\n/)[0]!;
  const lines = [header];
  for (const row of rows) {
    const file_name = row.dataset_id + ".docx";
    const info = { file_name, format: "DOCX", size_bytes: bytes.length, sha256 };
    for (const kind of ["original", "ingest"]) {
      writeFileSync(join(root, "files", kind, file_name), bytes);
      for (const [k, v] of Object.entries(info)) row[kind + "_" + k] = String(v);
    }
    row.verification_status = "VERIFIED";
    lines.push(header.split(",").map(k => '"' + row[k]!.replaceAll('"', '""') + '"').join(","));
    writeFileSync(join(root, row.dataset_id + ".provenance.json"), JSON.stringify({
      dataset_id: row.dataset_id, source_page_url: row.source_page_url, downloaded_at: date,
      source_download_url: null, source_attachment_label: null, original: info, ingest: info,
      conversion: { required: false }, validation: { checked_by: "fixture", checked_at: date, result: "VERIFIED" }
    }));
  }
  writeFileSync(join(root, "documents.csv"), lines.join("\n"));
  replace("document_relations.csv", "PENDING_SOURCE_CHECK", "VERIFIED");
  for (let i = 0; i < 2; i++) expect((await validateDemo(root)).errors).toEqual([]);
  writeFileSync(join(root, "files/ingest/d001.docx"), "changed");
  rmSync(join(root, "d002.provenance.json"));
  replace("d003.provenance.json", "d003.docx", "../d003.docx");
  expect((await validateDemo(root)).errors).toHaveLength(4);
});

test("rejects invalid references, cycles, duplicates and malformed UTF-8", async () => {
  replace("document_relations.csv", "ATTACHMENT", "REPLACES");
  replace("document_relations.csv", "r002,QT.TCHC.01,BM.02-QT.TCHC.01", "r001,BM.01-QT.TCHC.01,QT.TCHC.01");
  replace("rag_questions.csv", "QT.PDT.02", "MISSING");
  writeFileSync(join(root, "permission_matrix.csv"), Buffer.from([255]));
  const { errors } = await validateDemo(root);
  expect(errors).toEqual(expect.arrayContaining(["REPLACES cycle", "document_relations.csv #2: ID",
    expect.stringContaining("rag_questions.csv"), expect.stringContaining("UTF-8")]));
});
