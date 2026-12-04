import { toDocumentDto, type DocumentRecord } from "../../src/domain/documents/types";

test("unnamed initial documents display v1 without rewriting later/custom version labels", () => {
  const record = documentRecord("READY");
  expect(toDocumentDto(record).version).toBe("v1");
  expect(toDocumentDto({ ...record, file_revision: 1 }).version).toBeNull();
  expect(toDocumentDto({ ...record, version: "Release 2026" }).version).toBe("Release 2026");
});

function documentRecord(status: DocumentRecord["status"]): DocumentRecord {
  const now = new Date("2026-09-10T00:00:00.000Z");
  return {
    id: "64c000000000000000000001",
    title: "Tài liệu",
    original_file_name: "document.pdf",
    storage_key: "private/document.pdf",
    file_type: "PDF",
    mime_type: "application/pdf",
    file_size: 12,
    checksum_sha256: "checksum",
    category_id: "64c000000000000000000002",
    department_id: "64c000000000000000000003",
    access_level: "PUBLIC",
    allowed_department_ids: [],
    allowed_user_ids: [],
    status,
    processing_attempts: 1,
    chunk_count: 1,
    ai_summary: "Bản tóm tắt cũ",
    ai_summary_status: "READY",
    ai_summary_model: "chat-model",
    ai_summary_content_revision: 1,
    ai_summary_updated_at: now,
    ai_summary_error: { code: "OLD_ERROR", message: "Lỗi cũ" },
    created_by: "64c000000000000000000004",
    created_at: now,
    updated_at: now,
  };
}

describe("document DTO AI summary", () => {
  it("returns progress only to Admin and keeps lease/checkpoint internals private", () => {
    const record = documentRecord("PROCESSING");
    record.processing_progress = { stage: "EMBEDDING", percent: 60, updated_at: new Date().toISOString() };
    record.processing_lease_id = "private-worker";
    record.processing_resume = true;
    record.processing_checkpoint_attempt = 1;
    expect(toDocumentDto(record, true).processing_progress).toEqual(record.processing_progress);
    expect(toDocumentDto(record).processing_progress).toBeUndefined();
    expect(toDocumentDto(record, true)).not.toHaveProperty("processing_lease_id");
    expect(toDocumentDto(record, true)).not.toHaveProperty("processing_checkpoint_attempt");
    record.status = "PENDING";
    expect(toDocumentDto(record, true).processing_progress).toBeNull();
  });
  it("returns the current summary for a READY document", () => {
    expect(toDocumentDto(documentRecord("READY"))).toEqual(
      expect.objectContaining({
        ai_summary: "Bản tóm tắt cũ",
        ai_summary_status: "READY",
        ai_summary_model: "chat-model",
        ai_summary_content_revision: 1,
      }),
    );
  });

  it("hides a stale summary while the document is being processed again", () => {
    expect(toDocumentDto(documentRecord("PROCESSING"), true)).toEqual(
      expect.objectContaining({
        ai_summary: null,
        ai_summary_status: "PENDING",
        ai_summary_model: null,
        ai_summary_content_revision: null,
        ai_summary_updated_at: null,
        ai_summary_error: null,
      }),
    );
  });
});
