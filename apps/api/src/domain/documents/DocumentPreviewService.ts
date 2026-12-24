import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";
import { promisify } from "util";
import { ConflictError, ForbiddenError, DependencyUnavailableError, PayloadTooLargeError, UnsupportedMediaTypeError } from "../../common/errors/httpErrors";
import type { UserRecord } from "../auth/types";
import type { DocumentService } from "./DocumentService";
import type { DocumentRecord } from "./types";

const execFileAsync = promisify(execFile);
const officeTypes = new Set<DocumentRecord["file_type"]>(["DOC", "DOCX", "XLS", "XLSX"]);
let officeQueue: Promise<unknown> = Promise.resolve();

async function runOffice(config: LibreOfficePdfConverterConfig, args: string[]) {
  // The Windows console launcher waits for headless output reliably. Linux
  // continues to use the configured executable without substitution.
  let executable = config.executable;
  if (process.platform === "win32" && /\.exe$/iu.test(executable)) {
    const consoleLauncher = executable.replace(/\.exe$/iu, ".com");
    if (await fs.stat(consoleLauncher).then(stat => stat.isFile(), () => false)) executable = consoleLauncher;
  }
  const job = officeQueue.then(() => execFileAsync(executable, ["--headless", "--norestore", "--nofirststartwizard", ...args], { timeout: config.timeoutMs, windowsHide: true }));
  officeQueue = job.catch(() => undefined);
  return job;
}

export interface PdfRenditionConverter {
  convert(content: Buffer, fileType: DocumentRecord["file_type"]): Promise<Buffer>;
}

export interface DocumentPreviewProvider {
  renderSubmission?(documentId: string, actor: UserRecord): Promise<{ content: Buffer; mimeType: string }>;
  render(documentId: string, actor: UserRecord): Promise<{ document: DocumentRecord; content: Buffer }>;
}

export interface LibreOfficePdfConverterConfig {
  executable: string;
  timeoutMs: number;
  maxOutputBytes: number;
}

export class LibreOfficePdfConverter implements PdfRenditionConverter {
  constructor(private readonly config: LibreOfficePdfConverterConfig) {}

  async convert(content: Buffer, fileType: DocumentRecord["file_type"]): Promise<Buffer> {
    if (!officeTypes.has(fileType)) throw new UnsupportedMediaTypeError("Định dạng này không hỗ trợ tạo bản xem trước PDF");
    const workDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "document-preview-"));
    const profileDirectory = path.join(workDirectory, "profile");
    const sourcePath = path.join(workDirectory, `source.${fileType.toLowerCase()}`);
    const outputPath = path.join(workDirectory, "source.pdf");

    try {
      await fs.mkdir(profileDirectory);
      await fs.writeFile(sourcePath, content);
      await runOffice(this.config, [
        `-env:UserInstallation=${pathToFileURL(profileDirectory).href}`,
        "--convert-to",
        "pdf",
        "--outdir",
        workDirectory,
        sourcePath,
      ]);
      const output = await fs.stat(outputPath);
      if (output.size > this.config.maxOutputBytes) throw new PayloadTooLargeError("Bản xem trước PDF vượt quá giới hạn cấu hình");
      const rendition = await fs.readFile(outputPath);
      if (!rendition.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("LibreOffice did not produce a PDF");
      return rendition;
    } catch (error) {
      if (error instanceof PayloadTooLargeError) throw error;
      throw new DependencyUnavailableError("Không thể tạo bản xem trước PDF từ tài liệu Office");
    } finally {
      await fs.rm(workDirectory, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

/** Legacy DOC takes the same isolated local conversion path as PDF previews. */
export class LibreOfficeWordConverter {
  constructor(private readonly config: LibreOfficePdfConverterConfig) {}
  async convert(content: Buffer): Promise<Buffer> {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "document-reading-"));
    try {
      const profile = path.join(directory, "profile");
      await fs.mkdir(profile);
      const source = path.join(directory, "source.doc");
      await fs.writeFile(source, content);
      await runOffice(this.config, [`-env:UserInstallation=${pathToFileURL(profile).href}`, "--convert-to", "docx", "--outdir", directory, source]);
      const output = path.join(directory, "source.docx");
      if ((await fs.stat(output)).size > this.config.maxOutputBytes) throw new PayloadTooLargeError("Bản đọc vượt giới hạn cấu hình");
      const docx = await fs.readFile(output);
      if (docx.subarray(0, 4).toString("hex") !== "504b0304") throw new Error("Invalid Word rendition");
      return docx;
    } catch { throw new DependencyUnavailableError("Không thể chuyển DOC thành bản đọc"); }
    finally { await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined); }
  }
}

export class DocumentPreviewService implements DocumentPreviewProvider {
  private cached?: { key: string; value: Promise<Buffer> };
  constructor(private readonly documents: DocumentService, private readonly converter: PdfRenditionConverter) {}

  async renderSubmission(documentId: string, actor: UserRecord) {
    if (actor.role !== "ADMIN") throw new ForbiddenError();
    const { document, content } = await this.documents.downloadSubmission(documentId, actor);
    const text = document.file_type === "TXT" || document.file_type === "MD";
    const preview = document.file_type === "PDF" ? content : text ? content.subarray(0, 64 * 1024) : await this.converter.convert(content, document.file_type);
    await this.documents.assertSubmissionReviewer(documentId, actor, document.storage_key);
    return { content: preview, mimeType: text ? "text/plain; charset=utf-8" : "application/pdf" };
  }
  async render(documentId: string, actor: UserRecord) {
    actor = { ...actor };
    const metadata = await this.documents.assertReadingAccess(documentId, actor);
    if (metadata.status !== "READY") throw new ConflictError("Chỉ tài liệu READY mới có thể xem trực tiếp");
    if (metadata.file_type !== "PDF" && !officeTypes.has(metadata.file_type)) throw new UnsupportedMediaTypeError("Định dạng này không hỗ trợ xem trực tiếp");
    const key = `${metadata.id}:${metadata.checksum_sha256}:${metadata.file_type}`;
    if (this.cached?.key !== key) {
      const entry = { key, value: (async () => {
        const { content } = await this.documents.download(documentId, actor);
        return metadata.file_type === "PDF" ? content : this.converter.convert(content, metadata.file_type);
      })() };
      this.cached = entry;
      entry.value.catch(() => { if (this.cached === entry) this.cached = undefined; });
    }
    const content = await this.cached!.value;
    const current = await this.documents.assertReadingAccess(documentId, actor);
    if (current.status !== "READY" || current.checksum_sha256 !== metadata.checksum_sha256) throw new ConflictError("Tài liệu đã thay đổi; vui lòng tải lại");
    return { document: current, content };
  }
}
