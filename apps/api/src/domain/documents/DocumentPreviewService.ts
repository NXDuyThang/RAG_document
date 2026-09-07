import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";
import { promisify } from "util";
import { ConflictError, DependencyUnavailableError, PayloadTooLargeError, UnsupportedMediaTypeError } from "../../common/errors/httpErrors";
import type { UserRecord } from "../auth/types";
import type { DocumentService } from "./DocumentService";
import type { DocumentRecord } from "./types";

const execFileAsync = promisify(execFile);
const officeTypes = new Set<DocumentRecord["file_type"]>(["DOC", "DOCX", "XLS", "XLSX"]);

export interface PdfRenditionConverter {
  convert(content: Buffer, fileType: DocumentRecord["file_type"]): Promise<Buffer>;
}

export interface DocumentPreviewProvider {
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
      await execFileAsync(this.config.executable, [
        "--headless",
        `-env:UserInstallation=${pathToFileURL(profileDirectory).href}`,
        "--convert-to",
        "pdf",
        "--outdir",
        workDirectory,
        sourcePath,
      ], { timeout: this.config.timeoutMs, windowsHide: true });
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

export class DocumentPreviewService implements DocumentPreviewProvider {
  constructor(private readonly documents: DocumentService, private readonly converter: PdfRenditionConverter) {}

  async render(documentId: string, actor: UserRecord) {
    const metadata = await this.documents.get(documentId, actor);
    if (metadata.status !== "READY") throw new ConflictError("Chỉ tài liệu READY mới có thể xem trực tiếp");
    const { document, content } = await this.documents.download(documentId, actor);
    if (document.file_type === "PDF") return { document, content };
    if (!officeTypes.has(document.file_type)) throw new UnsupportedMediaTypeError("Định dạng này không hỗ trợ xem trực tiếp");
    return { document, content: await this.converter.convert(content, document.file_type) };
  }
}
