"use client";

import { useEffect, useState } from "react";
import type { PublicDocumentResponse } from "@document-rag/contracts";
import PublicStructuredDocumentView from "./PublicStructuredDocumentView";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const errorMessages: Record<string, string> = {
  NOT_FOUND: "Liên kết không tồn tại.",
  EXPIRED: "Liên kết này đã hết hạn.",
  REVOKED: "Liên kết này không còn khả dụng.",
  DOCUMENT_ARCHIVED: "Tài liệu hiện không còn khả dụng.",
};

export default function PublicDocumentView({ shareToken }: { shareToken: string }) {
  const [document, setDocument] = useState<PublicDocumentResponse["data"]>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${apiBase}/public/documents/${encodeURIComponent(shareToken)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(errorMessages[body.error?.code] ?? "Không thể mở liên kết này."); }
        const body = await response.json() as PublicDocumentResponse;
        setDocument(body.data);
      })
      .catch((reason) => { if (reason?.name !== "AbortError") setError(reason instanceof Error ? reason.message : "Không thể mở liên kết này."); });
    return () => controller.abort();
  }, [shareToken]);

  return <main className="public-document-page">
    <header className="public-document-header">
      <a href="/" aria-label="Hệ thống Tài liệu"><span className="public-document-logo" aria-hidden="true">NKS</span><strong>Hệ thống Tài liệu</strong></a>
      <span>Chế độ chỉ đọc</span>{document?.allow_download && <a className="btn-secondary" href={`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/download`}>Tải xuống</a>}
    </header>
    {error ? <section className="public-document-error" role="alert"><h1>Không thể mở tài liệu</h1><p>{error}</p><a className="btn-secondary" href="/">Về trang chủ</a></section>
      : !document ? <p className="public-document-loading">Đang tải tài liệu…</p>
        : <article className="public-document-card">
          <div className="public-document-title"><span>{document.file_type}</span><div><h1>{document.title}</h1>{document.document_code && <p>Mã tài liệu: {document.document_code}</p>}</div></div>
          <dl><div><dt>Phiên bản</dt><dd>{document.version ?? "—"}</dd></div><div><dt>Cập nhật</dt><dd>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(document.updated_at))}</dd></div></dl>
          {document.description && <p className="public-document-description">{document.description}</p>}
          <section className="public-document-content" aria-label="Nội dung tài liệu"><PublicStructuredDocumentView apiBase={apiBase} shareToken={shareToken} document={document} /></section>
          <footer>Liên kết chỉ cho phép xem. {document.allow_download ? "Chủ sở hữu đã cho phép tải bản gốc." : "Tải bản gốc không được cấp quyền."}</footer>
        </article>}
  </main>;
}
