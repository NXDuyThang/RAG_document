"use client";
import { confirmAction } from "../../../../components/confirmAction";
import { useParams, useSearchParams } from "next/navigation";
import { DocumentModes, DocumentToolbar } from "../../../../components/DocumentControls";
import { ControlIcon } from "../../../../components/ControlIcon";
import { ValidityEditor } from "../../../../components/DocumentValidity";
import SourceDocumentReader from "../../../../components/SourceDocumentReader";

import DocumentFileVersions from "../../../../components/DocumentFileVersions";

import AnimatedIcon from "../../../../components/AnimatedIcon";
import DocumentProcessingStatus from "../../../../components/DocumentProcessingStatus";
import type { ProcessingProgressDto } from "@document-rag/contracts";
import { useCallback, useEffect, useState, FormEvent, useMemo, useRef } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import { highlightSearchPhrase, useSearchDocumentNavigation } from "../../../../components/SearchDocumentNavigation";
import { AuthenticatedDocumentImage, StructuredDocumentTable, forceLeftAlignedStyle, sourceElementStyle, structuredBlockStyle, structuredTextHtml, usesLeftAlignedDocumentPresentation } from "../../../../components/StructuredDocumentPresentation";
import { buildReadingElements, documentReaderBlockStyle, lamHaiReadingEmphasis } from "../../../../components/documentReadingLayout";
import StructuredDocumentSheetView from "../../../../components/StructuredDocumentSheetView";
import StructuredDocumentEditor, { StructuredDocument } from "../../../../components/StructuredDocumentEditor";
import DocumentContentSearch from "../../../../components/DocumentContentSearch";
import { buildDocumentSearchSources } from "../../../../components/documentSearchQuery";
import { isSpreadsheetDocumentType } from "../../../../components/documentPresentation";
import DocumentAiSummary from "../../../../components/DocumentAiSummary";
import DocumentBookmarkButton from "../../../../components/DocumentBookmarkButton";
import { useDocumentBookmarks } from "../../../../components/documentBookmarks";
import { buildLoginUrl } from "../../../../components/authNavigation";
import DocumentShareDialog from "../../../../components/DocumentShareDialog";
import DocumentAudioPlayer from "../../../../components/DocumentAudioPlayer";
import QuestionAnswerView from "../../../../components/QuestionAnswerView";
import SuggestionInput from "../../../../components/SuggestionInput";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
// Giữ implementation để có thể bật lại theo yêu cầu; hiện không hiển thị điểm vào trên UI.
const STRUCTURED_EDITING_ENABLED = false;

interface Document { validity?: import("@document-rag/contracts").DocumentValidity | null;
  id: string;
  title: string;
  document_code: string | null;
  description: string | null;
  status: string;
  processing_progress?: ProcessingProgressDto | null;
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

function relationTargetLabel(document: Document) {
  return `${document.title}${document.document_code ? ` (${document.document_code})` : ""}`.trim();
}

const accessLevelLabels: Record<string, string> = {
  PUBLIC: "Toàn công ty",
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

export default function AdminDocumentDetailPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const searchParams = useSearchParams();
  const embedded = searchParams.get("embedded") === "viewer";
  const focusId = searchParams.get("focus");
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<"INFO" | "TEXT" | "SUMMARY" | "AUDIO" | "QA">("TEXT");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<StructuredDocument | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draftDocument, setDraftDocument] = useState<StructuredDocument | null>(null);
  const [documentHighlight, setDocumentHighlight] = useState("");
  const [linkMode, setLinkMode] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [relationValid, setRelationValid] = useState(false);
  const [showRelationForm, setShowRelationForm] = useState(false);
  const [relationError, setRelationError] = useState("");
  const relationDialogRef = useRef<HTMLDialogElement>(null);
  const relationSubmitting = useRef(false);
  const searchNavigation = useSearchDocumentNavigation(documentId, viewMode === "TEXT" && Boolean(structuredDoc) && !isEditing);
  const activeHighlight = documentHighlight || searchNavigation.activeItem?.highlight || "";
  const documentSearchSources = useMemo(() => buildDocumentSearchSources(structuredDoc, rawText), [rawText, structuredDoc]);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const bookmarks = useDocumentBookmarks(apiBase, token);

  const extractedKeywords = useMemo(() => {
    if (!rawText) return [];
    const matches = rawText.match(/\d+[\/\-][A-ZĐa-zđ0-9\/\-]+/g);
    if (!matches) return [];
    return Array.from(new Set(matches)).filter(m => m.length > 4);
  }, [rawText]);

  const [allDocs, setAllDocs] = useState<Document[]>([]);
  const relationTargets = useMemo(() => allDocs.filter(document => document.id !== documentId && document.status === "READY"), [allDocs, documentId]);
  const relationTargetOptions = useMemo(() => relationTargets.map(relationTargetLabel), [relationTargets]);

  useEffect(() => {
    const dialog = relationDialogRef.current;
    if (!showRelationForm || viewMode !== "TEXT" || !dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>("[name=target_document_name], [name=target_url]")?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [showRelationForm, viewMode]);

  function closeRelationForm() {
    if (!relationSubmitting.current) setRelationValid(false); setShowRelationForm(false);
  }

  const load = useCallback(async () => {
    if (!token) {
      window.location.replace(buildLoginUrl(window.location));
      return;
    }
    try {
      const [docRes, listRes, relRes] = await Promise.all([
        fetch(`${apiBase}/documents/${documentId}`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents/${documentId}/relations`, { headers: { authorization: `Bearer ${token}` } })
      ]);
      
      if (docRes.status === 401) {
        sessionStorage.removeItem("access_token");
        window.location.replace(buildLoginUrl(window.location));
        return;
      }
      if (docRes.status === 403 || docRes.status === 404) throw new Error("Bạn không có quyền truy cập tài liệu này.");
      if (!docRes.ok) throw new Error("Không thể tải tài liệu lúc này.");
      const [docBody, listBody] = await Promise.all([docRes.json(), listRes.ok ? listRes.json() : Promise.resolve({ data: [] })]);
      setAllDocs(listBody.data || []);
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
                  if (textBody.data.structured) setStructuredDoc({ revision: 0, ...textBody.data.structured });
              }
            } catch (e) {
              console.error("Failed to load preview or text", e);
            }
        }
      }
      
      const relBody = await relRes.json();
      setRelations(relBody.data);
    } catch (e: any) {
      setError(e.message || "Lỗi tải dữ liệu");
    }
  }, [documentId, token]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const waitingForSummary = doc?.status === "PENDING" || doc?.status === "PROCESSING" || doc?.ai_summary_status === "PENDING";
    if (!waitingForSummary) return;
    const interval = window.setInterval(() => {
      void fetch(`${apiBase}/documents/${documentId}`, { headers: { authorization: `Bearer ${token}` } })
        .then(async (response) => {
          if (!response.ok) return;
          const body = await response.json();
          if (body.data) {
            setDoc(body.data as Document);
            if (body.data.status === "READY" && (doc?.status === "PENDING" || doc?.status === "PROCESSING")) await load();
          }
        })
        .catch(() => undefined);
    }, 3_000);
    return () => window.clearInterval(interval);
  }, [doc?.ai_summary_status, doc?.status, documentId, token, load]);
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
  useEffect(() => { if (viewMode !== "TEXT") setRelationValid(false); setShowRelationForm(false); }, [viewMode]);

  async function download(id: string, name: string) {
    setBusy(true);
    const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
    URL.revokeObjectURL(url); setBusy(false);
  }

  async function createRelation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (relationSubmitting.current || busy) return;
    relationSubmitting.current = true;
    setRelationError("");
    setBusy(true);
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    
    let targetDocumentId: string | null = null;
    let targetUrl: string | null = null;
    if (linkMode === "INTERNAL") {
      const targetDocumentName = String(form.get("target_document_name") ?? "").trim();
      const targetDocument = relationTargets.find(document => relationTargetLabel(document) === targetDocumentName);
      if (!targetDocument) {
        setRelationError("Không tìm thấy tài liệu nội bộ. Vui lòng chọn từ danh sách.");
        setBusy(false);
        relationSubmitting.current = false;
        return;
      }
      targetDocumentId = targetDocument.id;
    } else {
      const inputUrl = String(form.get("target_url") ?? "").trim();
      targetUrl = /^https?:\/\//i.test(inputUrl) ? inputUrl : `https://${inputUrl}`;
    }

    const relation_type = form.get("relation_type");

    const note = form.get("note") as string;
    
    try {
      const res = await fetch(`${apiBase}/documents/${documentId}/relations`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ target_document_id: targetDocumentId, target_url: targetUrl, relation_type, note })
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error?.message || "Tạo liên kết thất bại");
      }
      formEl.reset();
      setRelationValid(false); setShowRelationForm(false);
      await load();
    } catch (err: unknown) {
      setRelationError(err instanceof Error ? err.message : "Tạo liên kết thất bại");
    } finally {
      setBusy(false);
      relationSubmitting.current = false;
    }
  }

  async function removeRelation(id: string) {
    if (!await confirmAction("Bạn có chắc muốn xóa liên kết này?")) return;
    try {
      const res = await fetch(`${apiBase}/document-relations/${id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Xóa thất bại");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  
  async function saveEdits() {
    if (!structuredDoc || !draftDocument) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/documents/${documentId}/structured-document`, {
        method: "PATCH",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ expected_revision: structuredDoc.revision ?? 0, structured_document: draftDocument })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error?.message ?? "Lưu văn bản thất bại");
      setStructuredDoc(body.data);
      setDraftDocument(null);
      setIsEditing(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function startEditing() {
    if (!structuredDoc) return;
    setError("");
    setDraftDocument(structuredClone(structuredDoc));
    setIsEditing(true);
  }

  async function cancelEditing() {
    if (!await confirmAction("Hủy các thay đổi chưa lưu?")) return;
    setDraftDocument(null);
    setIsEditing(false);
  }

  function renderStructuredContent() {
    const forceLeftAlign = usesLeftAlignedDocumentPresentation(doc?.file_type);

    if (!structuredDoc || !structuredDoc.pages) {
      const text = rawText || "Không có văn bản thô cho tài liệu này.";
      return <div data-search-document-content className="document-plain-reading" dangerouslySetInnerHTML={{ __html: highlightSearchPhrase(escapeHtmlText(text), activeHighlight) }} />;
    }

    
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

    if (isEditing && draftDocument) return <StructuredDocumentEditor value={draftDocument} disabled={busy} onChange={setDraftDocument} />;

    function injectLinks(inputText: string) {
      if (!inputText) return "";
      let result = inputText;
      relations.forEach(({ relation, targetDocument }) => {
        const externalUrl = safeExternalUrl(relation.target_url);
        const href = targetDocument ? `/admin/documents/${targetDocument.id}${relation.target_element_id ? `?focus=${encodeURIComponent(relation.target_element_id)}` : ""}` : externalUrl;
        const matchText = relation.note || targetDocument?.document_code || targetDocument?.title || externalUrl;
        if (!href || !matchText) return;
        if (matchText) {
          const normalizedMatchText = matchText.normalize("NFC");
          const chars = Array.from(String(normalizedMatchText).replace(/\s+/g, ''));
          const regexParts = chars.map((c: string) => {
            if (/[.*+?^${}()|[\]\\]/.test(c)) return '\\' + c;
            if (c === '-') return '[-–—]';
            return c;
          });
          const flexibleCode = regexParts.join('\\s*');
          const regex = new RegExp(`(${flexibleCode})`, "gi");
          
          const externalAttributes = externalUrl ? ' target="_blank" rel="noopener noreferrer"' : '';
          const hoverTitle = targetDocument?.title ?? "Mở liên kết bên ngoài";
          result = result.replace(regex, `<a href="${escapeHtmlAttribute(href)}" title="${escapeHtmlAttribute(hoverTitle)}"${externalAttributes} style="color: #215a42; text-decoration: underline; font-weight: 500; background-color: #e3eee8; padding: 0 4px; border-radius: 4px;">$1</a>`);
        }
      });
      return result;
    }

    const escapeHtml = escapeHtmlText;


    const renderPages = (pages: StructuredDocument["pages"], lamHaiReading: boolean) => {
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
    if (!doc || !["PDF", "DOC", "DOCX"].includes(doc.file_type) || isEditing) return fallback;
    const links = relations.filter(({ relation }) => relation.source_document_id === documentId).flatMap(({ relation, targetDocument }) => {
      const externalUrl = safeExternalUrl(relation.target_url);
      const href = targetDocument ? `/admin/documents/${targetDocument.id}` : externalUrl;
      const matchText = relation.note || targetDocument?.document_code || targetDocument?.title || externalUrl;
      return href && matchText ? [{ href, matchText, label: targetDocument?.title ?? relation.note ?? externalUrl ?? "Link", external: Boolean(externalUrl && !targetDocument) }] : [];
    });
    return <SourceDocumentReader apiBase={apiBase} documentId={documentId} token={token} title={doc.title} revision={structuredDoc?.revision ?? 0} embedded={embedded} hasText={Boolean(rawText.trim())} fallback={fallback} links={links} highlight={activeHighlight} sourcePages={structuredDoc?.pages ?? []} focusPage={searchNavigation.activeItem?.pageNumber ?? undefined} />;
  }

  if (embedded) {
    return <main style={{ minHeight: "100vh", margin: 0, background: "#fff", color: "#1e293b" }}>
      {error ? <p role="alert" style={{ margin: 0, padding: "20px", color: "#b91c1c" }}>{error}</p>
        : doc?.status === "READY" ? renderDocumentContent()
        : <p style={{ margin: 0, padding: "20px", color: "#64748b" }}>{doc ? "Tài liệu chưa sẵn sàng để xem." : "Đang tải nội dung tài liệu…"}</p>}
    </main>;
  }

  return (
    <AdminLayout title={doc ? doc.title : "Đang tải..."} activePath="/admin/documents" hideTitle={true}>
      <DocumentToolbar back="/admin/documents" doc={doc} busy={busy} download={() => { if (doc) void download(doc.id, doc.original_file_name); }}>
        {doc && <>
          <DocumentBookmarkButton documentId={doc.id} title={doc.title} bookmarked={bookmarks.bookmarkedIds.has(doc.id)} busy={bookmarks.busyId === doc.id} onToggle={bookmarks.toggle} />
          <DocumentShareDialog apiBase={apiBase} documentId={doc.id} token={token} canCreatePublic={doc.status === "READY"} accessLevel={doc.access_level} />
        </>}
      </DocumentToolbar>
      {error && <p className="error" role="alert">{error}</p>}
      {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
      
      <div className="admin-document-layout">
        
        {/* Cột trái: Thông tin chung & Nội dung */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {doc ? (
            <section className="card">
              <header className="doc-admin-heading">
                <div className="doc-admin-meta">
                  <span>{doc.document_code || "Chưa có mã"} · {accessLevelLabels[doc.access_level] ?? doc.access_level}</span>
                  <DocumentProcessingStatus status={doc.status} progress={doc.processing_progress} />
                </div>
                <h1>{doc.title}</h1>
                <div className="doc-meta-actions">
                  <ValidityEditor key={doc.id} period={doc.validity} token={token} url={apiBase + "/documents/" + doc.id}
                  onSaved={(validity, updated_at) => setDoc(prev => prev?.id === doc.id ? { ...prev, validity, updated_at } : prev)} />
                  <div className="doc-version-actions">
                    <DocumentFileVersions document={doc} apiBase={apiBase} token={token} disabled={busy || isEditing} onUploaded={async () => { setRawText(""); setStructuredDoc(null); setViewMode("INFO"); await load(); }} />
                    {viewMode === "TEXT" && !isEditing && <button type="button" className="doc-secondary" disabled={busy} aria-haspopup="dialog" aria-expanded={showRelationForm} aria-controls="add-document-relation-dialog" onClick={() => { setRelationError(""); setShowRelationForm(true); }}><ControlIcon name="link" />Thêm liên kết</button>}
                  </div>
                </div>
              </header>

            <DocumentModes value={viewMode} change={setViewMode} ready={doc.status === "READY"}
              summary={doc.ai_summary_status !== "DISABLED"} admin editing={isEditing} />

              {STRUCTURED_EDITING_ENABLED && viewMode === "TEXT" && structuredDoc && (
                <div style={{ marginTop: "12px", padding: "12px", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", background: "var(--ws-canvas, #0f172a)", border: "1px solid var(--ws-line, #334155)", borderRadius: "8px" }}>
                  {!isEditing ? (
                    <button type="button" className="btn-action" disabled={busy} onClick={startEditing}>Chỉnh sửa văn bản</button>
                  ) : (
                    <>
                      <button type="button" className="btn-action" disabled={busy} onClick={() => void saveEdits()}>{busy ? "Đang lưu..." : "Lưu thay đổi"}</button>
                      <button type="button" className="btn-secondary" disabled={busy} onClick={cancelEditing}>Hủy</button>
                    </>
                  )}
                  <span style={{ color: "var(--ws-muted, #94a3b8)", fontSize: "0.85rem" }}>Phiên bản nội dung: {structuredDoc.revision ?? 0}</span>
                </div>
              )}

              <div role="tabpanel" aria-labelledby={"doc-mode-" + (doc.status === "READY" ? viewMode : "INFO")}>
              {viewMode === "INFO" || doc.status !== "READY" ? (
                <div className="document-info-panel" style={{ marginTop: "20px", padding: 0, background: "transparent" }}>
                  <dl className="document-info-grid">
                    <div><dt>Mã tài liệu</dt><dd>{doc.document_code ?? "—"}</dd></div>
                    <div><dt>Phiên bản</dt><dd>{doc.version ?? "—"}</dd></div>
                    <div><dt>Định dạng</dt><dd>{doc.file_type}</dd></div>
                    <div><dt>Kích thước</dt><dd>{formatBytes(doc.file_size)}</dd></div>
                    <div><dt>Phạm vi truy cập</dt><dd>{accessLevelLabels[doc.access_level] ?? doc.access_level}</dd></div>
                    <div><dt>Cập nhật</dt><dd>{formatDate(doc.updated_at)}</dd></div>
                  </dl>
                  {doc.description && <div style={{ marginTop: "16px", padding: "16px", border: "1px solid var(--ws-line, #334155)", borderRadius: "10px", color: "var(--ws-text, #cbd5e1)", background: "var(--ws-canvas, #0f172a)" }}><strong style={{ display: "block", marginBottom: "6px", color: "var(--ws-text, #f8fafc)" }}>Mô tả</strong>{doc.description}</div>}
                </div>
              ) : viewMode === "AUDIO" ? (
                 <DocumentAudioPlayer apiBase={apiBase} documentId={doc.id} title={doc.title} token={token} />
              ) : viewMode === "SUMMARY" ? (
                 <DocumentAiSummary document={doc} />
              ) : viewMode === "QA" ? (
                 <div className="document-question-tab document-question-tab--admin"><QuestionAnswerView key={doc.id} admin documentScope={{ id: doc.id, title: doc.title }} /></div>
              ) : doc.status === "READY" ? (
                 (
                     <DocumentContentSearch contentReady documentTitle={doc.title} sources={documentSearchSources} onSearch={setDocumentHighlight} allowResultExpansion={!isSpreadsheetDocumentType(doc.file_type)}>
                       {renderDocumentContent()}
                     </DocumentContentSearch>
                 )
              ) : (
                 <p style={{ marginTop: "1rem", color: "var(--ws-muted, #94a3b8)" }}>Tài liệu chưa được xử lý hoặc không hỗ trợ xem trực tiếp trên trình duyệt. Vui lòng tải xuống để xem nội dung.</p>
              )}
              </div>
            </section>
          ) : (
            <div style={{ color: "var(--ws-muted, #94a3b8)" }}>Đang tải dữ liệu tài liệu...</div>
          )}
        </div>

        {/* Cột phải: Thêm & Xem liên kết */}
        <div style={{ display: isEditing || viewMode === "AUDIO" || viewMode === "QA" ? "none" : "flex", flexDirection: "column", gap: "24px" }}>
          {viewMode === "TEXT" && <dialog id="add-document-relation-dialog" ref={relationDialogRef} className="document-relation-dialog" aria-labelledby="relation-dialog-title" aria-describedby="relation-dialog-description" onCancel={(event) => { event.preventDefault(); closeRelationForm(); }} onClose={() => { setRelationValid(false); setShowRelationForm(false); setRelationError(""); relationDialogRef.current?.querySelector("form")?.reset(); }} onClick={(event) => {
            if (event.target !== event.currentTarget) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeRelationForm();
          }} onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:enabled, input:enabled, textarea:enabled, select:enabled, [tabindex='0']"));
            const first = controls[0];
            const last = controls[controls.length - 1];
            if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
              event.preventDefault();
              (event.shiftKey ? last : first)?.focus();
            }
          }}>
          <form id="add-document-relation-form" className="document-relation-form" onSubmit={createRelation} onInput={event => {
            const form = event.currentTarget;
            const data = new FormData(form);
            const target = String(data.get("target_document_name") ?? "").trim();
            const validTarget = linkMode === "INTERNAL"
              ? relationTargetOptions.includes(target)
              : Boolean(safeExternalUrl(String(data.get("target_url") ?? "")));
            setRelationValid(validTarget && form.matches(":valid"));
          }} aria-busy={busy}>
            <div className="document-relation-dialog-heading">
              <div><h2 id="relation-dialog-title">Thêm liên kết</h2><p id="relation-dialog-description">Liên kết tài liệu này với tài liệu nội bộ hoặc URL công khai.</p></div>
              <button type="button" className="document-relation-dialog-close" disabled={busy} onClick={closeRelationForm} aria-label="Đóng cửa sổ thêm liên kết"><AnimatedIcon name="close" size={20} /></button>
            </div>
            {relationError && <p className="error" role="alert">{relationError}</p>}
            <fieldset className="document-relation-fields" disabled={busy}>
            <fieldset className="document-relation-mode">
              <legend>Đích liên kết</legend>
              <label><input type="radio" name="relation_target_mode" checked={linkMode === "INTERNAL"} onChange={() => { setLinkMode("INTERNAL"); setRelationValid(false); }} /> Tài liệu hệ thống</label>
              <label><input type="radio" name="relation_target_mode" checked={linkMode === "EXTERNAL"} onChange={() => { setLinkMode("EXTERNAL"); setRelationValid(false); }} /> URL Internet</label>
            </fieldset>

            {linkMode === "INTERNAL" ? (
              <div>
                <label id="relation-target-document-label" htmlFor="relation-target-document">Tài liệu đích (Tìm kiếm theo tên hoặc mã)</label>
                <SuggestionInput id="relation-target-document" name="target_document_name" required options={relationTargetOptions} placeholder="Gõ để tìm kiếm tài liệu..." />
              </div>
            ) : (
              <div>
                <label htmlFor="relation-target-url">URL tài liệu công khai</label>
                <input id="relation-target-url" type="url" name="target_url" required placeholder="https://example.com/document.pdf" autoComplete="off" />
              </div>
            )}
            
            <div>
              <label htmlFor="relation-type">Loại liên kết</label>
              <select id="relation-type" name="relation_type" required defaultValue="">
                <option value="" disabled>Chọn loại liên kết...</option>
                <option value="REFERENCES">Tham chiếu (REFERENCES)</option>
                <option value="REPLACES">Thay thế (REPLACES)</option>
                <option value="ATTACHMENT">Đính kèm/Biểu mẫu (ATTACHMENT)</option>
                <option value="RELATED">Liên quan (RELATED)</option>
              </select>
            </div>
            
            <div>
              <label id="relation-note-label" htmlFor="relation-note">Từ khóa trong tài liệu đang mở (không bắt buộc)</label>
              <SuggestionInput id="relation-note" name="note" options={extractedKeywords} maxLength={1000} placeholder="VD: 233/QĐ hoặc Kế hoạch phát động..." />
            </div>
            </fieldset>
            <div className="document-relation-dialog-actions"><button type="button" className="btn-secondary" disabled={busy} onClick={closeRelationForm}>Hủy</button><button type="submit" className="btn-action" disabled={busy || !relationValid}>{busy ? "Đang tạo…" : "Tạo liên kết"}</button></div>
          </form></dialog>}
          
          <div className="card" style={{display: relations.length ? undefined : "none"}}>
            <h2 style={{ fontSize: "1.2rem", borderBottom: "1px solid var(--ws-line, #334155)", paddingBottom: "16px", margin: "0 0 16px 0" }}>Các liên kết hiện có</h2>
            {relations.length === 0 && <p style={{ color: "var(--ws-muted, #94a3b8)" }}>Chưa có liên kết nào.</p>}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {relations.map(({ relation, targetDocument }) => {
                const isTarget = relation.target_document_id === documentId;
                const otherDoc = targetDocument;
                const dir = isTarget ? "⬅" : "➡";
                const displayTitle = otherDoc?.title ?? relation.note ?? relation.target_url ?? (isTarget ? relation.source_document_id : relation.target_document_id) ?? "Liên kết";
                const externalUrl = safeExternalUrl(relation.target_url);
                const href = externalUrl ?? (otherDoc ? `/admin/documents/${otherDoc.id}` : null);
                
                return (
                  <div key={relation.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--ws-line, #334155)", paddingBottom: "16px" }}>
                    <div style={{ maxWidth: "80%" }}>
                      {href ? (
                        <a href={href} target={externalUrl ? "_blank" : undefined} rel={externalUrl ? "noopener noreferrer" : undefined} style={{ display: "block", color: "var(--theme-link, #60a5fa)", marginBottom: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: "bold" }} title={displayTitle}>{displayTitle}</a>
                      ) : (
                        <strong style={{ display: "block", color: "var(--ws-text, white)", marginBottom: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{displayTitle}</strong>
                      )}
                      <span style={{ color: "var(--ws-muted, #94a3b8)", fontSize: "0.85rem" }}>{relation.relation_type} {dir}</span>
                    </div>
                    <button className="danger-btn" onClick={() => void removeRelation(relation.id)} style={{ padding: "4px 8px" }}>Xóa</button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
