import JSZip from "jszip";
import { DocumentService } from "../../src/domain/documents/DocumentService";
import { DocumentAccessService } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { DocumentRecord } from "../../src/domain/documents/types";
import type { StructuredDocument } from "../../src/domain/processing/types";

export async function readingDocumentFixture() {
  const actor = { id: "64a000000000000000000001", role: "ADMIN", status: "ACTIVE", token_version: 0 } as UserRecord;
  const document = { id: "64c000000000000000000001", file_type: "DOCX", storage_key: "source", checksum_sha256: "source-hash", access_level: "RESTRICTED", allowed_user_ids: [], allowed_department_ids: [], status: "READY" } as unknown as DocumentRecord;
  const structured: StructuredDocument = { documentId: document.id, type: "structured_document", parserVersion: "test", pages: [{ pageNumber: 1, width: 800, height: 1000, elements: [{ id: "body", type: "paragraph", order: 0, text: "Nội dung đoạn văn." }, { id: "signature", type: "paragraph", order: 1, text: "Người hướng dẫn" }] }] };
  const zip = new JSZip();
  zip.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Nội dung đoạn văn.</w:t></w:r></w:p><w:p><w:pPr><w:tabs><w:tab w:val="center" w:pos="1560"/><w:tab w:val="center" w:pos="7088"/></w:tabs></w:pPr><w:r><w:tab/><w:tab/><w:t>Người hướng dẫn</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="12240"/><w:pgMar w:left="1440" w:right="1440"/></w:sectPr></w:body></w:document>');
  const original = await zip.generateAsync({ type: "nodebuffer" });
  const storage = { read: jest.fn(async () => original) };
  const repo = { findById: jest.fn(async (id: string) => id === document.id ? document : null) };
  const users = { findById: jest.fn(async () => actor) };
  const service = new DocumentService(repo as never, storage as never, {} as never, {} as never, new DocumentAccessService(), undefined, undefined, undefined, users as never);
  return { actor, document, structured, storage, repo, users, service };
}
