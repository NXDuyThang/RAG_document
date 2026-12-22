"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { DocumentModes, DocumentToolbar } from "../../../components/DocumentControls";
import DocumentProcessingStatus from "../../../components/DocumentProcessingStatus";
import { ValidityBadge } from "../../../components/DocumentValidity";
import { DocumentResponseError, readDocumentResource } from "../../../components/documentResource";
import SourceDocumentReader from "../../../components/SourceDocumentReader";

import AnimatedIcon from "../../../components/AnimatedIcon";
import { useEffect, useMemo, useRef, useState } from "react";
import UserLayout from "../../../components/UserLayout";
import { highlightSearchPhrase, useSearchDocumentNavigation } from "../../../components/SearchDocumentNavigation";
import { AuthenticatedDocumentImage, StructuredDocumentTable, forceLeftAlignedStyle, sourceElementStyle, structuredBlockStyle, structuredTextHtml, usesLeftAlignedDocumentPresentation } from "../../../components/StructuredDocumentPresentation";
import { buildReadingElements, documentReaderBlockStyle, lamHaiReadingEmphasis } from "../../../components/documentReadingLayout";
import StructuredDocumentSheetView from "../../../components/StructuredDocumentSheetView";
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

interface Document { validity?: import("@document-rag/contracts").DocumentValidity | null;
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

type ViewMode = "INFO" | "TEXT" | "SUMMARY" | "AUDIO" | "QA";

const relationLabels: Record<string, string> = {
  REFERENCES: "Tham chiếu",
  ATTACHMENT: "Biểu mẫu / đính kèm",
  REPLACES: "Thay thế",
  RELATED: "Liên quan",
};

const accessLevelLabels: Record<string, string> = {
  PUBLIC: "Công khai",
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

export default function DocumentDetailPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const searchParams = useSearchParams();
  const embedded = searchParams.get("embedded") === "viewer";
  const focusId = searchParams.get("focus");
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null, targetAccessDenied?: boolean }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const downloadController=useRef<AbortController>();
  const [reload, setReload] = useState(0);
  const [contentLoading, setContentLoading] = useState(true);
  const [contentError, setContentError] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("TEXT");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<any>(null);
  const [documentHighlight, setDocumentHighlight] = useState("");
  const searchNavigation = useSearchDocumentNavigation(documentId, viewMode === "TEXT" && Boolean(structuredDoc));
  const activeHighlight = documentHighlight || searchNavigation.activeItem?.highlight || "";
  const documentSearchSources = useMemo(() => buildDocumentSearchSources(structuredDoc, rawText), [rawText, structuredDoc]);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const bookmarks = useDocumentBookmarks(apiBase, token);





  useEffect(() => {
    const controller = new AbortController();
    downloadController.current?.abort();setBusy(false);
    let active = true, timer: ReturnType<typeof setTimeout> | undefined;
    let loadedContentKey: string | undefined, opened = false;
    const clearContent = () => { setRawText(""); setStructuredDoc(null); };
    setDoc(null); setRelations([]); clearContent(); setError(""); setContentError(""); setContentLoading(true);
    if (!token) { window.location.replace(buildLoginUrl(window.location)); return () => controller.abort(); }
    const options = { headers: { authorization: 'Bearer '+token }, signal: controller.signal };
    async function refresh() {
      let poll = false;
      try {
        const body = await readDocumentResource<{ data: Document }>(apiBase+'/documents/'+documentId, options, response => response.json());
        if (!active) return;
        const current = body.data;
        if (!current || current.id !== documentId) throw new Error("Invalid document");
        setDoc(current); setError("");
        if (!opened) {
          opened = true;
          void fetch(apiBase+'/documents/'+documentId+'/open', { ...options, method: 'POST' }).catch(() => undefined);
          void readDocumentResource<{data: typeof relations}>(apiBase+'/documents/'+documentId+'/relations', options, response=>response.json())
            .then(result=>{if(active)setRelations(result.data);}).catch(()=>{if(active)setRelations([]);});
        }
        poll = current.status === 'PENDING' || current.status === 'PROCESSING' || current.ai_summary_status === 'PENDING';
        const contentKey = [current.id,current.version,current.updated_at].join(':');
        if (current.status !== 'READY') { clearContent(); loadedContentKey = undefined; setContentLoading(false); }
        else if (loadedContentKey !== contentKey) {
          clearContent(); setContentError(""); setContentLoading(true);
          try {
            const text = await readDocumentResource<{data:{text?:string;structured?:unknown}}>(apiBase+'/documents/'+documentId+'/text', options, response=>response.json());
            if (!active) return;
            setRawText(text.data.text ?? ""); setStructuredDoc(text.data.structured ?? null); loadedContentKey = contentKey;
          } catch(reason) {
            if (!active) return;
            if (reason instanceof DocumentResponseError && [401,403].includes(reason.status)) throw reason;
            setContentError("Không thể tải nội dung đã xử lý. Bạn có thể thử lại hoặc tải bản gốc.");
          } finally { if(active)setContentLoading(false); }
        }
      } catch(reason) {
        if (!active) return;
        setDoc(null); setRelations([]); clearContent(); setContentLoading(false); poll = false;
        const status = reason instanceof DocumentResponseError ? reason.status : undefined;
        setError(status === 403 || status === 404 ? "Bạn không có quyền truy cập hoặc tài liệu không còn tồn tại." : "Không thể tải tài liệu lúc này. Vui lòng thử lại.");
        if (status === 401) { sessionStorage.removeItem('access_token'); window.location.replace(buildLoginUrl(window.location)); }
      } finally { if (active && poll) timer = setTimeout(()=>{void refresh();},3000); }
    }
    void refresh();
    return () => { active = false; controller.abort(); downloadController.current?.abort(); if(timer)clearTimeout(timer); };
  }, [documentId, token, reload]);
  useEffect(() => { if (searchNavigation.activeItem) setViewMode("TEXT"); }, [searchNavigation.activeItem]);
  useEffect(() => {
    const openAudio = (event: Event) => { if ((event as CustomEvent<string>).detail === documentId) setViewMode("AUDIO"); };
    window.addEventListener("document-audio-open", openAudio);
    return () => window.removeEventListener("document-audio-open", openAudio);
  }, [documentId]);
  useEffect(() => {
    if (!structuredDoc || !focusId) return;
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-source-element-ids]")).find((element) => element.dataset.sourceElementIds?.split(" ").includes(focusId));
    if (!target) return;
    target.classList.add("document-link-focus");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    const timeout = window.setTimeout(() => target.classList.remove("document-link-focus"), 4_000);
    return () => window.clearTimeout(timeout);
  }, [focusId, structuredDoc]);

  async function download(id: string, name: string) {
    downloadController.current?.abort();const controller=new AbortController();downloadController.current=controller;
    setBusy(true); setError("");
    try {
      const blob = await readDocumentResource(apiBase+'/documents/'+id+'/download', { headers: { authorization: 'Bearer '+token }, signal:controller.signal }, response=>response.blob());
      const url = URL.createObjectURL(blob), anchor = document.createElement('a');
      anchor.href = url; anchor.download = name; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(reason) {
      if(controller.signal.aborted)return;
      setError("Không thể tải bản gốc. Vui lòng kiểm tra kết nối và thử lại.");
      if (reason instanceof DocumentResponseError && [401,403,404].includes(reason.status)) {setDoc(null);setRawText("");setStructuredDoc(null);setRelations([]);}
    } finally {if(!controller.signal.aborted)setBusy(false);}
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
    if (contentLoading) return <p role="status" className="document-reading-description">Đang tải nội dung tài liệu…</p>;
    if (contentError) return <div className="document-reading-feedback" role="alert"><p>{contentError}</p><button type="button" className="btn-secondary" onClick={()=>setReload(value=>value+1)}>Thử tải lại nội dung</button></div>;
    const forceLeftAlign = usesLeftAlignedDocumentPresentation(doc?.file_type);
    if (!structuredDoc || !structuredDoc.pages?.length) {
      const text = rawText || "Không có văn bản thô cho tài liệu này.";
      return <div data-search-document-content className="document-plain-reading" dangerouslySetInnerHTML={{ __html: highlightSearchPhrase(escapeHtmlText(text), activeHighlight) }} />;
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
      maxHeight: isSpreadsheetDocumentType(doc?.file_type) ? (embedded ? "100vh" : "85vh") : undefined,
      height: isSpreadsheetDocumentType(doc?.file_type) && embedded ? "100vh" : undefined,
      overflowY: isSpreadsheetDocumentType(doc?.file_type) ? "auto" : "visible",
      overflowX: isSpreadsheetDocumentType(doc?.file_type) ? "auto" : "visible",
      border: embedded ? "none" : "1px solid #e2e8f0",
      fontFamily: "Arial, Helvetica, sans-serif",
      fontSize: "16px",
      lineHeight: "1.7",
      color: "#1e293b",
      boxShadow: "0 1px 3px rgba(0,0,0,0.1)"
    };

    const renderPages = (pages: any[], lamHaiReading: boolean) => {
    const mergedElements = buildReadingElements(pages, doc?.file_type);

    const renderedElements: React.ReactNode[] = [];
    mergedElements.forEach((el: any) => {
        if (el.type === "table" && el.rows) {
           renderedElements.push(<StructuredDocumentTable key={el.id} element={el} readingLayout={forceLeftAlign} forceLeftAlign={forceLeftAlign} htmlForText={(text) => highlightSearchPhrase(injectLinks(escapeHtml(text)), activeHighlight)} />);
        } else if (el.type === "image" && el.media_ref) {
           renderedElements.push(<div key={el.id} data-source-page={el.__pageNumber} data-source-element-ids={el.__sourceElementIds.join(" ")}><AuthenticatedDocumentImage apiBase={apiBase} documentId={documentId} element={el} token={token} /></div>);
        } else {
           const text = String(el.text || "").trim();
           if (!text) return;
           const escaped = structuredTextHtml(el, (runText) => highlightSearchPhrase(injectLinks(escapeHtml(runText)), activeHighlight));
           const sourceProps = { "data-source-page": el.__pageNumber, "data-source-element-ids": el.__sourceElementIds.join(" ") };
           const savedStyle: React.CSSProperties = {
             ...sourceElementStyle(el.style),
             whiteSpace: "pre-wrap",
           };
           const emphasis = lamHaiReading ? lamHaiReadingEmphasis(el) : undefined;
           const isHeading = emphasis === "title" || emphasis === "section";
           renderedElements.push(<div
             key={el.id}
             role={isHeading ? "heading" : undefined}
             aria-level={isHeading ? el.heading_level ?? 2 : undefined}
             data-reading-emphasis={emphasis}
             data-block-type={el.type}
             data-physical-line={el.line_id ? true : undefined}
             {...sourceProps}
             style={forceLeftAlign ? { ...documentReaderBlockStyle(el), ...el.__readingStyle } : forceLeftAlignedStyle({ ...structuredBlockStyle(el.type, text, el.heading_level), ...savedStyle }, false)}
             dangerouslySetInnerHTML={{ __html: escaped }}
           />);
        }
      });

    return renderedElements;
    };

    const extractedContent = <StructuredDocumentSheetView
      fileType={doc?.file_type}
      documentCode={doc?.document_code}
      reflow
      pages={structuredDoc.pages}
      activeElementIds={searchNavigation.activeItem?.elementIds}
      containerStyle={{ ...containerStyle, borderRadius: embedded ? 0 : containerStyle.borderRadius, textAlign: "left" }}
      renderPages={renderPages}
    />;
    return extractedContent;
  }

  function renderDocumentContent() {
    const fallback = renderStructuredContent();
    if (!doc || !["PDF", "DOC", "DOCX"].includes(doc.file_type)) return fallback;
    const links = relations.filter(({ relation }) => relation.source_document_id === documentId).flatMap(({ relation, targetDocument }) => {
      const externalUrl = safeExternalUrl(relation.target_url);
      const href = targetDocument ? `/documents/${targetDocument.id}` : externalUrl;
      const matchText = relation.note || targetDocument?.document_code || targetDocument?.title || externalUrl;
      return href && matchText ? [{ href, matchText, label: targetDocument?.title ?? relation.note ?? externalUrl ?? "Link", external: Boolean(externalUrl && !targetDocument) }] : [];
    });
    return <SourceDocumentReader apiBase={apiBase} documentId={documentId} token={token} title={doc.title} sourceVersion={doc.version ?? doc.updated_at} revision={structuredDoc?.revision ?? 0} embedded={embedded} hasText={Boolean(rawText.trim())} fallback={fallback} links={links} highlight={activeHighlight} sourcePages={structuredDoc?.pages ?? []} focusPage={searchNavigation.activeItem?.pageNumber ?? undefined} />;
  }

  if (embedded) {
    return <main style={{ minHeight: "100vh", margin: 0, background: "#fff", color: "#1e293b" }}>
      {error ? <p role="alert" style={{ margin: 0, padding: "20px", color: "#b91c1c" }}>{error}</p>
        : doc?.status === "READY" ? renderDocumentContent()
        : <p style={{ margin: 0, padding: "20px", color: "#64748b" }}>{doc ? "Tài liệu chưa sẵn sàng để xem." : "Đang tải nội dung tài liệu…"}</p>}
    </main>;
  }

  return (
    <UserLayout title={doc ? doc.title : "Đang tải..."} activePath="/documents" hideTitle={true}>
      <DocumentToolbar back="/documents" doc={doc} busy={busy} download={() => { if (doc) void download(doc.id, doc.original_file_name); }}>
        {doc && <>
          <DocumentBookmarkButton documentId={doc.id} title={doc.title} bookmarked={bookmarks.bookmarkedIds.has(doc.id)} busy={bookmarks.busyId === doc.id} onToggle={bookmarks.toggle} />
          <DocumentShareDialog apiBase={apiBase} documentId={doc.id} token={token} canCreatePublic={false} />
        </>}
      </DocumentToolbar>
      {error && <p className="error" role="alert">{error}</p>}
      {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
      
      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
        {doc ? (
          <section className="card document-view-page">
            <header className="doc-admin-heading doc-reader-heading">
              <div className="doc-admin-meta"><span>{doc.document_code || "Chưa có mã"}</span>
                <DocumentProcessingStatus status={doc.status} />
              </div>
              <h1>{doc.title}</h1>
              {viewMode === "TEXT" ? <details className="hub-meta">
                <summary>Thông tin và thời hạn</summary>
                {doc.description && <p>{doc.description}</p>}
                <ValidityBadge period={doc.validity} detail />
              </details> : <>
                {doc.description && <p>{doc.description}</p>}
                <ValidityBadge period={doc.validity} detail />
              </>}
            </header>

            <DocumentModes value={viewMode} change={setViewMode} ready={doc.status === "READY"}
              summary={doc.ai_summary_status !== "DISABLED"} />

            {viewMode === "INFO" ? <div className="document-info-panel" role="tabpanel" aria-labelledby={"doc-mode-" + viewMode}>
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
              <div role="tabpanel" aria-labelledby={"doc-mode-" + viewMode}><DocumentAudioPlayer apiBase={apiBase} documentId={doc.id} title={doc.title} token={token} /></div>
            ) : viewMode === "SUMMARY" ? (
              <div role="tabpanel" aria-labelledby={"doc-mode-" + viewMode}><DocumentAiSummary document={doc} /></div>
            ) : viewMode === "QA" ? (
              <div role="tabpanel" aria-labelledby={"doc-mode-" + viewMode} className="document-question-tab"><QuestionAnswerView key={doc.id} documentScope={{ id: doc.id, title: doc.title }} /></div>
            ) : doc.status === "READY" ? (
              <div role="tabpanel" aria-labelledby={"doc-mode-" + viewMode} className="linked-document-presentation">
                <div className="document-view-content">
                  {(
                    <DocumentContentSearch contentReady={!contentLoading && !contentError} documentTitle={doc.title} sources={documentSearchSources} onSearch={setDocumentHighlight} allowResultExpansion={!isSpreadsheetDocumentType(doc.file_type)}>
                      {renderDocumentContent()}
                    </DocumentContentSearch>
                  )}
                </div>
                {relations.length > 0 && <aside className="document-relation-rail" aria-label="Tài liệu liên quan">
                  <strong>Tài liệu liên quan</strong>
                  {renderRelations(true)}
                </aside>}
              </div>
            ) : (
              <p className="document-view-unavailable">Tài liệu chưa được xử lý hoặc chưa sẵn sàng để xem trực tiếp. Bạn có thể quay lại khi trạng thái là READY.</p>
            )}
          </section>
        ) : error ? (
          <section className="document-view-unavailable" role="alert"><h2>Không thể mở tài liệu</h2><p>{error}</p><button type="button" className="btn-secondary" onClick={()=>setReload(value=>value+1)}>Thử tải lại</button><Link className="btn-secondary" href="/documents">Về danh sách tài liệu</Link></section>
        ) : (
          <div style={{ color: "var(--ws-muted, #94a3b8)" }}>Đang tải dữ liệu tài liệu...</div>
        )}
      </div>
    </UserLayout>
  );
}
