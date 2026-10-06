"use client";

import { useEffect, useState } from "react";
import type { PublicDocumentResponse } from "@document-rag/contracts";
import DocumentAiSummary from "./DocumentAiSummary";
import PublicDocumentAudioPlayer from "./PublicDocumentAudioPlayer";
import PublicOriginalDocumentViewer from "./PublicOriginalDocumentViewer";
import PublicStructuredDocumentView from "./PublicStructuredDocumentView";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const errorMessages: Record<string, string> = {
  NOT_FOUND: "Liên kết không tồn tại.",
  EXPIRED: "Liên kết này đã hết hạn.",
  REVOKED: "Liên kết này không còn khả dụng.",
  DOCUMENT_ARCHIVED: "Tài liệu hiện không còn khả dụng.",
};
type ViewMode = "INFO" | "TEXT" | "AUDIO" | "ORIGINAL" | "SUMMARY" | "LINKS";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let index = 1; value >= 1024 && index < units.length; index += 1) { value /= 1024; unit = units[index]; }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${unit}`;
}

export default function PublicDocumentView({ shareToken }: { shareToken: string }) {
  const [document, setDocument] = useState<PublicDocumentResponse["data"]>();
  const [viewMode, setViewMode] = useState<ViewMode>("INFO");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setDocument(undefined); setError(""); setViewMode("INFO");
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
      <a href="/" aria-label="Hệ thống Tài liệu"><span className="public-document-logo" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></svg></span><strong>Hệ thống Tài liệu</strong></a>
      <div className="public-document-header-actions"><span>Chế độ chỉ đọc</span>{document?.allow_download && <a className="public-download-button" href={`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/download`}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4" /></svg>Tải bản gốc</a>}</div>
    </header>
    {error ? <section className="public-document-error" role="alert"><h1>Không thể mở tài liệu</h1><p>{error}</p><a className="btn-secondary" href="/">Về trang chủ</a></section>
      : !document ? <p className="public-document-loading">Đang tải tài liệu…</p>
        : <article className="public-document-card">
          <header className="public-document-title"><span>{document.file_type}</span><div><h1>{document.title}</h1><p>{document.description || "Tài liệu được chia sẻ ở chế độ chỉ đọc"}</p></div></header>
          <div className="public-document-tabs" role="tablist" aria-label="Chế độ xem tài liệu">
            <button type="button" role="tab" aria-selected={viewMode === "INFO"} className={viewMode === "INFO" ? "active" : ""} onClick={() => setViewMode("INFO")}>Thông tin</button>
            <button type="button" role="tab" aria-selected={viewMode === "TEXT"} className={viewMode === "TEXT" ? "active" : ""} onClick={() => setViewMode("TEXT")}>Nội dung</button>
            {document.allow_audio && document.audio?.status === "READY" && <button type="button" role="tab" aria-selected={viewMode === "AUDIO"} className={viewMode === "AUDIO" ? "active" : ""} onClick={() => setViewMode("AUDIO")}>Âm thanh</button>}
            <button type="button" role="tab" aria-selected={viewMode === "ORIGINAL"} className={viewMode === "ORIGINAL" ? "active" : ""} disabled={!(document.allow_original_view ?? document.allow_download)} title={!(document.allow_original_view ?? document.allow_download) ? "Chủ liên kết chưa cho phép xem bản gốc" : undefined} onClick={() => setViewMode("ORIGINAL")}>Bản gốc</button>
            <button type="button" role="tab" aria-selected={viewMode === "LINKS"} className={viewMode === "LINKS" ? "active" : ""} onClick={() => setViewMode("LINKS")}>Liên kết</button>
            {document.ai_summary_status !== "DISABLED" && <button type="button" role="tab" aria-selected={viewMode === "SUMMARY"} className={viewMode === "SUMMARY" ? "active" : ""} onClick={() => setViewMode("SUMMARY")}>Tóm tắt</button>}
          </div>
          {viewMode === "INFO" ? <section className="public-document-panel public-document-info" role="tabpanel">
            <dl>
              <div><dt>Mã tài liệu</dt><dd>{document.document_code ?? "—"}</dd></div>
              <div><dt>Phiên bản</dt><dd>{document.version ?? "—"}</dd></div>
              <div><dt>Định dạng</dt><dd>{document.file_type}</dd></div>
              <div><dt>Kích thước</dt><dd>{formatBytes(document.file_size)}</dd></div>
              <div><dt>Quyền sử dụng</dt><dd>Chỉ đọc{document.allow_download ? ", được tải bản gốc" : ""}</dd></div>
              <div><dt>Danh mục</dt><dd>{document.category_name || "Chưa có danh mục"}</dd></div>
              <div><dt>Cập nhật</dt><dd>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(document.updated_at))}</dd></div>
            </dl>
            <div className="public-document-description"><h2>Mô tả</h2><p>{document.description || "Chưa có mô tả cho tài liệu này."}</p></div>
          </section> : viewMode === "TEXT" ? <section className="public-document-panel public-document-content" role="tabpanel" aria-label="Nội dung tài liệu"><PublicStructuredDocumentView apiBase={apiBase} shareToken={shareToken} document={document} /></section>
            : viewMode === "AUDIO" && document.allow_audio && document.audio?.status === "READY" ? <section className="public-document-panel" role="tabpanel"><PublicDocumentAudioPlayer document={document} sectionBase={`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/audio/${document.audio.id}/sections`} /></section>
              : viewMode === "ORIGINAL" && (document.allow_original_view ?? document.allow_download) ? <section className="public-document-panel public-document-original" role="tabpanel"><PublicOriginalDocumentViewer apiBase={apiBase} shareToken={shareToken} title={document.title} /></section>
                : viewMode === "LINKS" ? <section className="public-document-panel public-document-links" role="tabpanel" aria-label="Tài liệu liên kết">
                  <header className="public-links-heading"><h2>Tài liệu liên kết</h2><p>Các tài liệu được liên kết với tài liệu đang xem.</p></header>
                  {document.relations.length === 0 ? <div className="public-links-empty"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 .1l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.1l-3 3a5 5 0 0 0 7 7l2-2" /></svg><h3>Chưa có tài liệu liên kết</h3><p>Các tài liệu liên kết sẽ xuất hiện tại đây khi được bổ sung.</p></div> : <div className="public-related-list">{document.relations.map((relation, index) => <article key={index} className="public-related-card">
                    {relation.requires_login ? <><h3>Tài liệu yêu cầu quyền truy cập</h3><p>Đăng nhập để xem theo quyền được cấp.</p><a className="public-related-login" href="/login">Đăng nhập →</a></> : <>
                      <a href={relation.target_url ?? `/s/${relation.short_code}`} {...(relation.target_url ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{relation.title}</a>
                      <p>{relation.document_code || ""}{relation.file_type ? ` · ${relation.file_type}` : ""}{relation.version ? ` · ${relation.version}` : ""}</p>
                      {relation.summary && <p>{relation.summary}</p>}
                    </>}
                  </article>)}</div>}
                </section>
                : viewMode === "SUMMARY" ? <section className="public-document-panel public-document-summary" role="tabpanel"><DocumentAiSummary document={{ status: "READY", ai_summary: document.ai_summary, ai_summary_status: document.ai_summary_status }} /></section>
                  : <p className="public-document-unavailable" role="tabpanel">Chế độ xem này không khả dụng với liên kết hiện tại.</p>}
          <footer>Liên kết chỉ cho phép xem. {document.allow_download ? "Chủ sở hữu đã cho phép tải bản gốc." : "Tải bản gốc chưa được cấp quyền."}</footer>
        </article>}
  </main>;
}
