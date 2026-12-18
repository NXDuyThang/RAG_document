"use client";
import Link from "next/link";

import AnimatedIcon from "./AnimatedIcon";

import { useEffect, useState } from "react";
import type { PublicDocumentResponse } from "@document-rag/contracts";
import DocumentAiSummary from "./DocumentAiSummary";
import PublicDocumentAudioPlayer from "./PublicDocumentAudioPlayer";
import PublicStructuredDocumentView from "./PublicStructuredDocumentView";
import ThemeControl from "./ThemeControl";
import KnowledgeHubBrand from "./KnowledgeHubBrand";
import { ControlIcon } from "./ControlIcon";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const errorMessages: Record<string, string> = {
  NOT_FOUND: "Liên kết không tồn tại.",
  EXPIRED: "Liên kết này đã hết hạn.",
  REVOKED: "Liên kết này không còn khả dụng.",
  SHARE_APPROVAL_REQUIRED: "Liên kết đã bị chặn theo chính sách bảo mật. Vui lòng liên hệ Admin để được chia sẻ lại.",
  SHARE_CHANGED: "Quyền chia sẻ đã thay đổi. Vui lòng mở lại liên kết hoặc liên hệ Admin.",
  DOCUMENT_ARCHIVED: "Tài liệu hiện không còn khả dụng.",
};
type ViewMode = "INFO" | "TEXT";
type ContentPanel = "AUDIO" | "SUMMARY" | null;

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
  const [contentPanel, setContentPanel] = useState<ContentPanel>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setDocument(undefined); setError(""); setViewMode("INFO"); setContentPanel(null);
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
    <a className="public-document-skip" href="#shared-document-content">Chuyển đến tài liệu</a>
    <header className="public-document-header">
      <KnowledgeHubBrand />
      <div className="public-document-theme"><ThemeControl /></div>
    </header>
    {error ? <section id="shared-document-content" tabIndex={-1} className="public-document-error" role="alert"><span className="public-document-state-icon"><AnimatedIcon name="lock" size={28} /></span><h1>Không thể mở tài liệu</h1><p>{error}</p><Link className="btn-secondary" href="/">Về trang chủ</Link></section>
      : !document ? <p id="shared-document-content" tabIndex={-1} className="public-document-loading" role="status">Đang tải tài liệu…</p>
        : <article id="shared-document-content" tabIndex={-1} className="public-document-card">
          <header className="public-document-title">
            <span className="feature-icon public-document-mark"><AnimatedIcon name="document" size={30} /></span>
            <div>
              <div className="public-document-title-meta"><span className="public-document-file-type">{document.file_type}</span><span className="public-document-readonly"><AnimatedIcon name="eye" size={16} />Chế độ chỉ đọc</span></div>
              <h1 className="public-document-header-title">{document.title}</h1>
              {(document.document_code || document.version) && <p className="public-document-subtitle">{[document.document_code, document.version].filter(Boolean).join(" · ")}</p>}
            </div>
          </header>
          <div className="public-document-toolbar">
          {document.allow_download && <a className="public-download-button" href={`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/download`}><AnimatedIcon name="download" size={18} />Tải bản gốc</a>}
          <div className="public-document-tabs" role="tablist" aria-label="Chế độ xem tài liệu">
            <button type="button" role="tab" aria-selected={viewMode === "INFO"} className={viewMode === "INFO" ? "active" : ""} onClick={() => { setViewMode("INFO"); setContentPanel(null); }}><ControlIcon name="info" />Thông tin</button>
            <button type="button" role="tab" aria-selected={viewMode === "TEXT"} className={viewMode === "TEXT" ? "active" : ""} onClick={() => setViewMode("TEXT")}><AnimatedIcon name="document" size={18} />Nội dung</button>
          </div>
          </div>
          {viewMode === "INFO" ? <section className="public-document-panel public-document-info" role="tabpanel">
            <div className="public-document-overview">
              <div className="public-document-description"><h2 className="feature-inline"><ControlIcon name="summary" />Mô tả</h2><p>{document.description || "Chưa có mô tả cho tài liệu này."}</p></div>
              <div className="public-document-details">
                <h2 className="feature-inline"><ControlIcon name="info" />Chi tiết tài liệu</h2>
                <dl>
                  <div><dt>Danh mục</dt><dd>{document.category_name || "Chưa có danh mục"}</dd></div>
                  <div><dt>Kích thước</dt><dd>{formatBytes(document.file_size)}</dd></div>
                  <div><dt>Cập nhật</dt><dd><time dateTime={document.updated_at}>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(document.updated_at))}</time></dd></div>
                  <div><dt>Quyền sử dụng</dt><dd>{document.allow_download ? "Đọc và tải bản gốc" : "Chỉ đọc"}</dd></div>
                </dl>
              </div>
            </div>
            <section className="public-document-links" aria-label="Tài liệu liên kết">
                  <header className="public-links-heading"><h2 className="feature-inline"><ControlIcon name="link" />Tài liệu liên kết</h2></header>
                  {document.relations.length === 0 ? <div className="public-links-empty"><h3>Chưa có tài liệu liên kết</h3></div> : <div className="public-related-list">{document.relations.map((relation, index) => <article key={index} className="public-related-card">
                    {relation.requires_login ? <><h3>Tài liệu yêu cầu quyền truy cập</h3><p>Đăng nhập để xem theo quyền được cấp.</p><a className="public-related-login" href="/login">Đăng nhập <AnimatedIcon name="arrow" size={20} /></a></> : <>
                      <a href={relation.target_url ?? `/s/${relation.short_code}`} {...(relation.target_url ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{relation.title}</a>
                      <p>{relation.document_code || ""}{relation.file_type ? ` · ${relation.file_type}` : ""}{relation.version ? ` · ${relation.version}` : ""}</p>
                      {relation.summary && <p>{relation.summary}</p>}
                    </>}
                  </article>)}</div>}
                </section>
          </section> : viewMode === "TEXT" ? <section className="public-document-panel public-document-content" role="tabpanel" aria-label="Nội dung tài liệu">
            {(document.allow_audio && document.audio?.status === "READY" || document.ai_summary_status !== "DISABLED") && <div className="public-content-tools" role="group" aria-label="Công cụ đọc tài liệu">
              {document.allow_audio && document.audio?.status === "READY" && <button type="button" aria-expanded={contentPanel === "AUDIO"} aria-controls="public-content-audio" onClick={() => setContentPanel((panel) => panel === "AUDIO" ? null : "AUDIO")}><AnimatedIcon name="volume" size={20} />Âm thanh</button>}
              {document.ai_summary_status !== "DISABLED" && <button type="button" aria-expanded={contentPanel === "SUMMARY"} aria-controls="public-content-summary" onClick={() => setContentPanel((panel) => panel === "SUMMARY" ? null : "SUMMARY")}><AnimatedIcon name="chat" size={20} />Tóm tắt</button>}
            </div>}
            {contentPanel && <div className="public-content-panel">
              {contentPanel === "AUDIO" && <button type="button" className="public-content-panel-close" aria-label="Đóng bảng nội dung" title="Đóng" onClick={() => setContentPanel(null)}><AnimatedIcon name="close" size={20} /></button>}
              {contentPanel === "AUDIO" && document.allow_audio && document.audio?.status === "READY" && <section id="public-content-audio" aria-label="Âm thanh tài liệu"><PublicDocumentAudioPlayer document={document} sectionBase={`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/audio/${document.audio.id}/sections`} /></section>}
              {contentPanel === "SUMMARY" && document.ai_summary_status !== "DISABLED" && <section id="public-content-summary" className="public-document-summary" aria-label="Tóm tắt tài liệu"><DocumentAiSummary document={{ status: "READY", ai_summary: document.ai_summary, ai_summary_status: document.ai_summary_status }} headingAction={<button type="button" className="public-content-panel-close" aria-label="Đóng tóm tắt" title="Đóng" onClick={() => setContentPanel(null)}><AnimatedIcon name="close" size={20} /></button>} /></section>}
            </div>}
            <PublicStructuredDocumentView apiBase={apiBase} shareToken={shareToken} document={document} />
          </section>
            : null}

          <footer><span className="public-document-footer-brand"><AnimatedIcon name="share" size={16} />Chia sẻ qua AI Knowledge Hub</span><span>Liên kết chỉ cho phép xem. {document.allow_download ? "Chủ sở hữu đã cho phép tải bản gốc." : "Tải bản gốc chưa được cấp quyền."}</span></footer>
        </article>}
  </main>;
}
