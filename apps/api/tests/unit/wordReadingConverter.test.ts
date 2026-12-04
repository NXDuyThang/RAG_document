import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { LibreOfficeWordConverter } from "../../src/domain/documents/DocumentPreviewService";

jest.mock("child_process", () => ({ execFile: jest.fn() }));
const execute = execFile as unknown as jest.Mock;
const converter = () => new LibreOfficeWordConverter({ executable: "configured-office", timeoutMs: 1234, maxOutputBytes: 100 });
afterEach(() => jest.resetAllMocks());
test("uses an isolated hidden Office process with configured timeout and cleans both source and rendition", async () => {
  let workDirectory = "";
  execute.mockImplementation((_file, args, options, callback) => {
    workDirectory = path.dirname(args.at(-1));
    expect(options).toMatchObject({ timeout: 1234, windowsHide: true });
    expect(args).toContain("--headless"); expect(args).toContain("docx");
    void fs.writeFile(path.join(workDirectory, "source.docx"), Buffer.from("504b0304", "hex")).then(() => callback(null, "", ""));
  });
  expect(await converter().convert(Buffer.from("legacy"))).toEqual(Buffer.from("504b0304", "hex"));
  await expect(fs.stat(workDirectory)).rejects.toMatchObject({ code: "ENOENT" });
});
test.each(["timeout", "invalid", "oversized"])("cleans temporary files and hides %s converter details", async mode => {
  let workDirectory = "";
  execute.mockImplementation((_file, args, _options, callback) => {
    workDirectory = path.dirname(args.at(-1));
    if (mode === "timeout") return callback(new Error("private executable path"));
    void fs.writeFile(path.join(workDirectory, "source.docx"), Buffer.from(mode === "invalid" ? "invalid" : "x".repeat(101))).then(() => callback(null, "", ""));
  });
  await expect(converter().convert(Buffer.from("legacy"))).rejects.toMatchObject({ code: "DEPENDENCY_UNAVAILABLE", message: "Không thể chuyển DOC thành bản đọc" });
  await expect(fs.stat(workDirectory)).rejects.toMatchObject({ code: "ENOENT" });
});
