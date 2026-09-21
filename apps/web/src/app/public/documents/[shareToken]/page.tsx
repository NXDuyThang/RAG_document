"use client";

import { useEffect, useState } from "react";
import type { PublicDocumentResponse } from "@document-rag/contracts";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function PublicDocumentPage({ params }: { params: { shareToken: string } }) {
  const [document, setDocument] = useState<PublicDocumentResponse["data"]>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${apiBase}/public/documents/${encodeURIComponent(params.shareToken)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const body = await response.json() as PublicDocumentResponse;
        setDocument(body.data);
      })
      .catch((reason) => { if (reason?.name !== "AbortError") setError("Liên kết không tồn tại, đã bị thu hồi hoặc tài liệu không còn được công khai."); });
    return () => controller.abort();
  }, [params.shareToken]);

  return <main className="public-document-page">
    <header className="public-document-header"><a href="/" aria-label="Trang chủ">Hệ thống Tài liệu</a><span>Chế độ chỉ đọc</span></header>
    {error ? <section className="public-document-error" role="alert"><h1>Không thể mở tài liệu</h1><p>{error}</p></section>
      : !document ? <p className="public-document-loading">Đang tải tài liệu…</p>
        : <article className="public-document-card">
          <div className="public-document-title"><span>{document.file_type}</span><div><h1>{document.title}</h1>{document.document_code && <p>Mã tài liệu: {document.document_code}</p>}</div></div>
          <dl><div><dt>Phiên bản</dt><dd>{document.version ?? "—"}</dd></div><div><dt>Cập nhật</dt><dd>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(document.updated_at))}</dd></div></dl>
          {document.description && <p className="public-document-description">{document.description}</p>}
          <section className="public-document-content" aria-label="Nội dung tài liệu"><pre>{document.content}</pre></section>
          <footer>Liên kết chỉ cho phép xem nội dung. Tệp gốc và các chức năng nội bộ không được cung cấp.</footer>
        </article>}
  </main>;
}
