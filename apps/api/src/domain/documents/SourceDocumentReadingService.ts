import { ConflictError, DependencyUnavailableError, UnsupportedMediaTypeError } from "../../common/errors/httpErrors";
import type { UserRecord } from "../auth/types";
import type { DocumentService } from "./DocumentService";
import { renderSourceWordHtml } from "./SourceWordHtml";

export interface WordSourceConverter { convert(content: Buffer): Promise<Buffer> }

export class SourceDocumentReadingService {
  // Bounded to one rendition. Deduplicate concurrent/repeated requests without
  // ever using a cache hit as a substitute for a fresh access check.
  private cached?: { key: string; html: Promise<string> };
  constructor(private readonly documents: DocumentService, private readonly converter: WordSourceConverter, private readonly maxBytes: number) {}

  async render(documentId: string, actor: UserRecord, revision = 0): Promise<{ html: string; format: "source-word-html" }> {
    actor = { ...actor };
    const metadata = await this.documents.assertReadingAccess(documentId, actor);
    if (metadata.status !== "READY" || revision > 0) throw new ConflictError("Dùng nội dung đã lưu cho tài liệu chưa sẵn sàng hoặc đã chỉnh sửa");
    if (metadata.file_type !== "DOCX" && metadata.file_type !== "DOC") throw new UnsupportedMediaTypeError("Bản đọc này chỉ dành cho DOC/DOCX");
    const key = `${metadata.id}:${metadata.checksum_sha256}`;
    if (this.cached?.key !== key) {
      const entry = { key, html: (async () => {
        const { content } = await this.documents.download(documentId, actor);
        const docx = metadata.file_type === "DOC" ? await this.converter.convert(content) : content;
        return renderSourceWordHtml(docx, this.maxBytes);
      })() };
      this.cached = entry;
      entry.html.catch(() => { if (this.cached === entry) this.cached = undefined; });
    }
    let html: string;
    try { html = await this.cached!.html; }
    catch { throw new DependencyUnavailableError("Chưa thể dựng bản đọc từ tệp gốc; bạn vẫn có thể xem nội dung đã lưu"); }
    const current = await this.documents.assertReadingAccess(documentId, actor);
    if (current.status !== "READY" || current.checksum_sha256 !== metadata.checksum_sha256) throw new ConflictError("Tài liệu đã thay đổi; vui lòng tải lại");
    return { html, format: "source-word-html" };
  }
}
