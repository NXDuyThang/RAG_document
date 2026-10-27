"use client";

import AnimatedIcon from "../../../components/AnimatedIcon";
import { useEffect, useMemo, useState } from "react";
import UserLayout from "../../../components/UserLayout";
import { highlightSearchPhrase, useSearchDocumentNavigation } from "../../../components/SearchDocumentNavigation";
import { AuthenticatedDocumentImage, StructuredDocumentTable, forceLeftAlignedStyle, hasAdjacentPreviousTable, sourceElementStyle, structuredBlockStyle, structuredTextHtml, usesLeftAlignedDocumentPresentation } from "../../../components/StructuredDocumentPresentation";
import StructuredDocumentSheetView from "../../../components/StructuredDocumentSheetView";
import OriginalDocumentViewer from "../../../components/OriginalDocumentViewer";
import DocumentContentSearch from "../../../components/DocumentContentSearch";
import { buildDocumentSearchSources } from "../../../components/documentSearchQuery";
import { isSpreadsheetDocumentType } from "../../../components/documentPresentation";
import DocumentAiSummary from "../../../components/DocumentAiSummary";
import DocumentBookmarkButton from "../../../components/DocumentBookmarkButton";
import { useDocumentBookmarks } from "../../../components/documentBookmarks";
import { buildLoginUrl } from "../../../components/authNavigation";
import DocumentShareDialog from "../../../components/DocumentShareDialog";
import DocumentAudioPlayer from "../../../components/DocumentAudioPlayer";
import QuestionAnswerView from "../../../components/QuestionAnswerView";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

interface Document {
  id: string;
  title: string;
  document_code: string | null;
  description: string | null;
  status: string;
  access_level: string;
  original_file_name: string;
  file_type: string;
  file_size: number;
  version: string | null;
  created_at: string;
  updated_at: string;
  ai_summary?: string | null;
  ai_summary_status?: "PENDING" | "READY" | "FAILED" | "DISABLED";
}
interface Relation { id: string; source_document_id: string; target_document_id: string | null; target_url: string | null; relation_type: string; note?: string; target_element_id?: string | null; target_document?: Document; }

type ViewMode = "INFO" | "TEXT" | "ORIGINAL" | "SUMMARY" | "AUDIO" | "QA";

const relationLabels: Record<string, string> = {
  REFERENCES: "Tham chiếu",
  ATTACHMENT: "Biểu mẫu / đính kèm",
  REPLACES: "Thay thế",
  RELATED: "Liên quan",
};

const accessLevelLabels: Record<string, string> = {
  PUBLIC: "Công khai nội bộ",
  DEPARTMENT: "Theo phòng ban",
  RESTRICTED: "Hạn chế",
};

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB"];
  let size = value / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && size >= 1024; index += 1) {
    size /= 1024;
    unit = units[index];
  }
  return `${size >= 10 ? size.toFixed(0) : size.toFixed(1)} ${unit}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(date);
}

function safeExternalUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

const escapeHtmlAttribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeHtmlText = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default function DocumentDetailPage({ params, searchParams }: { params: { documentId: string }; searchParams?: { embedded?: string; focus?: string } }) {
  const { documentId } = params;
  const embedded = searchParams?.embedded === "viewer";
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null, targetAccessDenied?: boolean }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("TEXT");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<any>(null);
  const [documentHighlight, setDocumentHighlight] = useState("");
  const searchNavigation = useSearchDocumentNavigation(documentId, viewMode === "TEXT" && Boolean(structuredDoc));
  const activeHighlight = documentHighlight || searchNavigation.activeItem?.highlight || "";
  const documentSearchSources = useMemo(() => buildDocumentSearchSources(structuredDoc, rawText), [rawText, structuredDoc]);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const bookmarks = useDocumentBookmarks(apiBase, token);





  async function load() {
    if (!token) {
      window.location.replace(buildLoginUrl(window.location));
      return;
    }
    try {
      const [docRes, relRes] = await Promise.all([
        fetch(`${apiBase}/documents/${documentId}`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents/${documentId}/relations`, { headers: { authorization: `Bearer ${token}` } })
      ]);

      if (docRes.status === 401) {
        sessionStorage.removeItem("access_token");
        window.location.replace(buildLoginUrl(window.location));
        return;
      }
      if (docRes.status === 403 || docRes.status === 404) throw new Error("Bạn không có quyền truy cập tài liệu này.");
      if (!docRes.ok) throw new Error("Không thể tải tài liệu lúc này.");

      const docBody = await docRes.json();
      const document = docBody.data as Document | undefined;
      if (document) {
        setDoc(document);
        void fetch(`${apiBase}/documents/${documentId}/open`, { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => undefined);
        if (document.status === "READY") {
          try {
            const textRes = await fetch(`${apiBase}/documents/${documentId}/text`, { headers: { authorization: `Bearer ${token}` } });
            if (textRes.ok) {
              const textBody = await textRes.json();
              if (textBody.data.text) setRawText(textBody.data.text);
              if (textBody.data.structured) setStructuredDoc(textBody.data.structured);
            }
          } catch (e) {
            console.error("Failed to load preview or text", e);
          }
        }
      }
      else throw new Error("Tài liệu không tồn tại hoặc không đủ quyền truy cập.");

      if (relRes.ok) {
        const relBody = await relRes.json();
        setRelations(relBody.data);
      }
    } catch (e: any) {
      setError(e.message || "Không thể tải dữ liệu.");
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [documentId]);
  useEffect(() => {
    const waitingForSummary = doc?.status === "PENDING" || doc?.status === "PROCESSING" || doc?.ai_summary_status === "PENDING";
    if (!waitingForSummary) return;
    const interval = window.setInterval(() => {
      void fetch(`${apiBase}/documents/${documentId}`, { headers: { authorization: `Bearer ${token}` } })
        .then(async (response) => {
          if (!response.ok) return;
          const body = await response.json();
          if (body.data) setDoc(body.data as Document);
        })
        .catch(() => undefined);
    }, 3_000);
    return () => window.clearInterval(interval);
  }, [doc?.ai_summary_status, doc?.status, documentId, token]);
  useEffect(() => { if (searchNavigation.activeItem) setViewMode("TEXT"); }, [searchNavigation.activeItem]);
  useEffect(() => {
    const openAudio = (event: Event) => { if ((event as CustomEvent<string>).detail === documentId) setViewMode("AUDIO"); };
    window.addEventListener("document-audio-open", openAudio);
    return () => window.removeEventListener("document-audio-open", openAudio);
  }, [documentId]);
  useEffect(() => {
    if (!structuredDoc || !searchParams?.focus) return;
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-source-element-ids]")).find((element) => element.dataset.sourceElementIds?.split(" ").includes(searchParams.focus!));
    if (!target) return;
    target.classList.add("document-link-focus");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    const timeout = window.setTimeout(() => target.classList.remove("document-link-focus"), 4_000);
    return () => window.clearTimeout(timeout);
  }, [searchParams?.focus, structuredDoc]);

  async function download(id: string, name: string) {
    setBusy(true);
    const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
    URL.revokeObjectURL(url); setBusy(false);
  }

  function relationDestination(relation: Relation, targetDocument: Document | null) {
    const isIncoming = relation.target_document_id === documentId;
    const externalUrl = safeExternalUrl(relation.target_url);
    const href = externalUrl ?? (targetDocument ? `/documents/${targetDocument.id}${relation.target_element_id ? `?focus=${encodeURIComponent(relation.target_element_id)}` : ""}` : null);
    const title = targetDocument?.title ?? relation.note ?? externalUrl ?? "Liên kết tài liệu";
    return { isIncoming, externalUrl, href, title };
  }

  function renderRelations(compact = false) {
    if (relations.length === 0) return <p className="document-relations-empty">Chưa có liên kết tài liệu.</p>;

    return <div className={compact ? "document-relation-list document-relation-list--compact" : "document-relation-list"}>
      {relations.map(({ relation, targetDocument, targetAccessDenied }) => {
        const destination = relationDestination(relation, targetDocument);
        const relationLabel = relationLabels[relation.relation_type] ?? relation.relation_type;
        const preview = targetAccessDenied ? "Tài liệu này yêu cầu quyền truy cập." : targetDocument?.description || relation.note || (destination.externalUrl ? "Tài liệu công khai trên Internet." : "Mở trang View Document của tài liệu này.");
        const content = <>
          <span className="document-relation-kind">{relationLabel} {destination.isIncoming ? "←" : "→"}</span>
          <strong>{targetAccessDenied ? "Tài liệu yêu cầu quyền truy cập" : destination.title}</strong>
          {targetDocument?.document_code && <small>{targetDocument.document_code}</small>}
          <span className="document-relation-preview" role="tooltip">{preview}</span>
        </>;

        return destination.href ? (
          <a key={relation.id} className="document-relation-link" href={destination.href} target={destination.externalUrl ? "_blank" : undefined} rel={destination.externalUrl ? "noopener noreferrer" : undefined}>
            {content}
          </a>
        ) : <div key={relation.id} className="document-relation-link document-relation-link--disabled">{content}</div>;
      })}
    </div>;
  }

  function renderStructuredContent() {
    const forceLeftAlign = usesLeftAlignedDocumentPresentation(doc?.file_type);
    if (!structuredDoc || !structuredDoc.pages) {
      const text = rawText || "Không có văn bản thô cho tài liệu này.";
      return <div data-search-document-content style={{ whiteSpace: "pre-wrap", padding: "1.25rem", fontFamily: "Arial, Helvetica, sans-serif", fontSize: "16px", lineHeight: 1.7, textAlign: "left" }} dangerouslySetInnerHTML={{ __html: highlightSearchPhrase(escapeHtmlText(text), activeHighlight) }} />;
    }

    function injectLinks(inputText: string) {
      if (!inputText) return "";
      let result = inputText;
      relations.forEach(({ relation, targetDocument }) => {
        const externalUrl = safeExternalUrl(relation.target_url);
        const href = targetDocument ? `/documents/${targetDocument.id}${relation.target_element_id ? `?focus=${encodeURIComponent(relation.target_element_id)}` : ""}` : externalUrl;
        const matchText = relation.note || targetDocument?.document_code || targetDocument?.title || externalUrl;
        if (!href || !matchText) return;
        const chars = Array.from(matchText.normalize("NFC").replace(/\s+/g, ''));
        const regexParts = chars.map(c => {
          if (/[.*+?^${}()|[\]\\]/.test(c)) return '\\' + c;
          if (c === '-') return '[-–—]';
          return c;
        });
        const regex = new RegExp(`(${regexParts.join('\\s*')})`, "gi");
        const externalAttributes = externalUrl ? ' target="_blank" rel="noopener noreferrer"' : '';
        const hoverTitle = targetDocument?.title ?? "Mở liên kết bên ngoài";
        result = result.replace(regex, `<a href="${escapeHtmlAttribute(href)}" title="${escapeHtmlAttribute(hoverTitle)}"${externalAttributes} style="color: #215a42; text-decoration: underline; font-weight: 500; background-color: #e3eee8; padding: 0 4px; border-radius: 4px;">$1</a>`);
      });
      return result;
    }

    const escapeHtml = escapeHtmlText;

    const containerStyle: React.CSSProperties = { 
      whiteSpace: "normal", 
      padding: embedded ? "24px" : "clamp(20px, 4vw, 48px)",
      background: "#fff", 
      borderRadius: "8px", 
      maxHeight: embedded ? "100vh" : "85vh",
      height: embedded ? "100vh" : undefined,
      overflowY: "auto",
      overflowX: "auto",
      border: embedded ? "none" : "1px solid #e2e8f0",
      fontFamily: "Arial, Helvetica, sans-serif",
      fontSize: "16px",
      lineHeight: "1.7",
      color: "#1e293b",
      boxShadow: "0 1px 3px rgba(0,0,0,0.1)"
    };

    const renderPages = (pages: any[]) => {
    const allElements: any[] = [];
    pages.forEach((page: any) => {
      allElements.push(...page.elements.map((element: any) => ({ ...element, __pageNumber: page.pageNumber, __sourceElementIds: [element.id] })));
    });

    const mergedElements: any[] = [];
    let lastTableIndex = -1;

    for (const el of allElements) {
       let clonedEl = { ...el, rows: el.rows ? [...el.rows] : undefined };

       if (clonedEl.type === "table" && clonedEl.rows && clonedEl.rows.length > 0) {
           if (searchNavigation.activeItem) {
               mergedElements.push(clonedEl);
               lastTableIndex = mergedElements.length - 1;
               continue;
           }
           if (hasAdjacentPreviousTable(lastTableIndex, mergedElements.length)) {
               const prevTable = mergedElements[lastTableIndex];
               const prevCols = prevTable.rows[0].length;
               const currCols = clonedEl.rows[0].length;
               
               if (prevCols === currCols) {
                   let canMerge = true;
                   for (let i = lastTableIndex + 1; i < mergedElements.length; i++) {
                       const midEl = mergedElements[i];
                       if (midEl.type === "table") { canMerge = false; break; }
                       if ((midEl.text || "").length > 150) { canMerge = false; break; } 
                   }
                   
                   if (canMerge) {
                       const header1 = prevTable.rows[0];
                       const header2 = clonedEl.rows[0];
                       
                       let isDuplicateHeader = true;
                       for (let c = 0; c < prevCols; c++) {
                           const h1 = (header1[c] || "").trim().toLowerCase().replace(/\s+/g, '');
                           const h2 = (header2[c] || "").trim().toLowerCase().replace(/\s+/g, '');
                           if (h1 !== h2) {
                               isDuplicateHeader = false;
                               break;
                           }
                       }
                       
                       if (isDuplicateHeader) {
                           prevTable.rows.push(...clonedEl.rows.slice(1));
                           prevTable.__sourceElementIds.push(...clonedEl.__sourceElementIds);
                           continue;
                       }
                   }
               }
           }
           mergedElements.push(clonedEl);
           lastTableIndex = mergedElements.length - 1;
       } else {
           mergedElements.push(clonedEl);
       }
    }

    const renderedElements: React.ReactNode[] = [];
    mergedElements.forEach((el: any) => {
        if (el.type === "table" && el.rows) {
           renderedElements.push(<StructuredDocumentTable key={el.id} element={el} forceLeftAlign={forceLeftAlign} htmlForText={(text) => highlightSearchPhrase(injectLinks(escapeHtml(text)), activeHighlight)} />);
        } else if (el.type === "image" && el.media_ref) {
           renderedElements.push(<div key={el.id} data-source-page={el.__pageNumber} data-source-element-ids={el.__sourceElementIds.join(" ")}><AuthenticatedDocumentImage apiBase={apiBase} documentId={documentId} element={el} token={token} forceLeftAlign={forceLeftAlign} /></div>);
        } else {
           const text = String(el.text || "").trim();
           if (!text) return;
           const escaped = structuredTextHtml(el, (runText) => highlightSearchPhrase(injectLinks(escapeHtml(runText)), activeHighlight));
           const sourceProps = { "data-source-page": el.__pageNumber, "data-source-element-ids": el.__sourceElementIds.join(" ") };
           const savedStyle: React.CSSProperties = {
             ...sourceElementStyle(el.style),
             whiteSpace: "pre-wrap",
           };
           renderedElements.push(<div key={el.id} {...sourceProps} style={forceLeftAlignedStyle({ ...structuredBlockStyle(el.type, text, el.heading_level), ...savedStyle }, forceLeftAlign)} dangerouslySetInnerHTML={{ __html: escaped }} />);
        }
      });

    return renderedElements;
    };

    return <StructuredDocumentSheetView
      pages={structuredDoc.pages}
      activeElementIds={searchNavigation.activeItem?.elementIds}
      containerStyle={{ ...containerStyle, borderRadius: embedded ? 0 : containerStyle.borderRadius, textAlign: "left" }}
      renderPages={renderPages}
    />;
  }

  if (embedded) {
    return <main style={{ minHeight: "100vh", margin: 0, background: "#fff", color: "#1e293b" }}>
      {error ? <p role="alert" style={{ margin: 0, padding: "20px", color: "#b91c1c" }}>{error}</p>
        : doc?.status === "READY" ? renderStructuredContent()
        : <p style={{ margin: 0, padding: "20px", color: "#64748b" }}>{doc ? "Tài liệu chưa sẵn sàng để xem." : "Đang tải nội dung tài liệu…"}</p>}
    </main>;
  }

  return (
    <UserLayout title={doc ? doc.title : "Đang tải..."} activePath="/documents" hideTitle={true}>
      <div className="document-detail-toolbar">
        <a href="/documents"><AnimatedIcon name="arrow" direction="left" size={20} /> Quay lại trang tài liệu</a>
        {doc && <div className="document-detail-actions">
          <DocumentShareDialog apiBase={apiBase} documentId={doc.id} token={token} canCreatePublic={doc.status === "READY"} />
          <button type="button" className="btn-action" disabled={busy || doc.status !== "READY"} onClick={() => void download(doc.id, doc.original_file_name)}>{busy ? "Đang tải…" : "Tải bản gốc"}</button>
          <DocumentBookmarkButton documentId={doc.id} title={doc.title} bookmarked={bookmarks.bookmarkedIds.has(doc.id)} busy={bookmarks.busyId === doc.id} onToggle={bookmarks.toggle} />
        </div>}
      </div>
      {error && <p style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", border: "1px solid #ef4444", marginBottom: "24px" }}>{error}</p>}
      {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
      
      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
        {doc ? (
          <section className="card document-view-page">
            <header className="document-view-heading">
              <div>
                <span className="document-view-code">{doc.document_code ?? "Không có mã tài liệu"}</span>
                <h1>{doc.title}</h1>
                <p>{doc.description || "Tài liệu nội bộ doanh nghiệp"}</p>
              </div>
              <span className={`document-status document-status--${doc.status.toLowerCase()}`}>{doc.status}</span>
            </header>

            <div className="document-view-tabs" role="tablist" aria-label="Chế độ xem tài liệu">
              <button type="button" role="tab" aria-selected={viewMode === "INFO"} className={viewMode === "INFO" ? "active" : ""} onClick={() => setViewMode("INFO")}>Thông tin</button>
              <button type="button" role="tab" aria-selected={viewMode === "TEXT"} className={viewMode === "TEXT" ? "active" : ""} onClick={() => setViewMode("TEXT")}>Nội dung</button>
              <button type="button" role="tab" aria-selected={viewMode === "AUDIO"} className={viewMode === "AUDIO" ? "active" : ""} disabled={doc.status !== "READY"} onClick={() => setViewMode("AUDIO")}>Âm thanh</button>
              <button type="button" role="tab" aria-selected={viewMode === "ORIGINAL"} className={viewMode === "ORIGINAL" ? "active" : ""} disabled={doc.file_type !== "PDF" || doc.status !== "READY"} onClick={() => { setDocumentHighlight(""); setViewMode("ORIGINAL"); }}>Bản gốc</button>
              {doc.ai_summary_status !== "DISABLED" && <button type="button" role="tab" aria-selected={viewMode === "SUMMARY"} className={viewMode === "SUMMARY" ? "active" : ""} onClick={() => setViewMode("SUMMARY")}>Tóm tắt</button>}
              <button type="button" role="tab" aria-selected={viewMode === "QA"} className={viewMode === "QA" ? "active" : ""} disabled={doc.status !== "READY"} onClick={() => setViewMode("QA")}>Hỏi đáp</button>
            </div>

            {viewMode === "INFO" ? <div className="document-info-panel" role="tabpanel">
              <dl className="document-info-grid">
                <div><dt>Mã tài liệu</dt><dd>{doc.document_code ?? "—"}</dd></div>
                <div><dt>Phiên bản</dt><dd>{doc.version ?? "—"}</dd></div>
                <div><dt>Định dạng</dt><dd>{doc.file_type}</dd></div>
                <div><dt>Kích thước</dt><dd>{formatBytes(doc.file_size)}</dd></div>
                <div><dt>Phạm vi truy cập</dt><dd>{accessLevelLabels[doc.access_level] ?? doc.access_level}</dd></div>
                <div><dt>Cập nhật</dt><dd>{formatDate(doc.updated_at)}</dd></div>
              </dl>
              <section className="document-related-section">
                <h2>Liên kết tài liệu</h2>
                <p>Di chuột hoặc dùng phím Tab để xem trước; chọn để mở tài liệu đích.</p>
                {renderRelations()}
              </section>
            </div> : viewMode === "AUDIO" ? (
              <div role="tabpanel"><DocumentAudioPlayer apiBase={apiBase} documentId={doc.id} title={doc.title} text={rawText} structuredDocument={structuredDoc} token={token} /></div>
            ) : viewMode === "SUMMARY" ? (
              <div role="tabpanel"><DocumentAiSummary document={doc} /></div>
            ) : viewMode === "QA" ? (
              <div role="tabpanel" className="document-question-tab"><QuestionAnswerView documentScope={{ id: doc.id, title: doc.title }} /></div>
            ) : doc.status === "READY" ? (
              <div role="tabpanel" className="linked-document-presentation">
                <div className="document-view-content">
                  {viewMode === "ORIGINAL" ? (
                    <OriginalDocumentViewer apiBase={apiBase} documentId={doc.id} fileType={doc.file_type} title={doc.title} token={token} />
                  ) : (
                    <DocumentContentSearch contentReady documentTitle={doc.title} sources={documentSearchSources} onSearch={setDocumentHighlight} allowResultExpansion={!isSpreadsheetDocumentType(doc.file_type)}>
                      {renderStructuredContent()}
                    </DocumentContentSearch>
                  )}
                </div>
                <aside className="document-relation-rail" aria-label="Tài liệu liên quan">
                  <strong>Tài liệu liên quan</strong>
                  {renderRelations(true)}
                </aside>
              </div>
            ) : (
              <p className="document-view-unavailable">Tài liệu chưa được xử lý hoặc chưa sẵn sàng để xem trực tiếp. Bạn có thể quay lại khi trạng thái là READY.</p>
            )}
          </section>
        ) : error ? (
          <section className="document-view-unavailable" role="alert"><h2>Không thể mở tài liệu</h2><p>{error}</p><a className="btn-secondary" href="/documents">Về danh sách tài liệu</a></section>
        ) : (
          <div style={{ color: "var(--ws-muted, #94a3b8)" }}>Đang tải dữ liệu tài liệu...</div>
        )}
      </div>
    </UserLayout>
  );
}
