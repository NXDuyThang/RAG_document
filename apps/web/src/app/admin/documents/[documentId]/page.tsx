"use client";

import AnimatedIcon from "../../../../components/AnimatedIcon";
import { useEffect, useState, FormEvent, useMemo } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import { highlightSearchPhrase, useSearchDocumentNavigation } from "../../../../components/SearchDocumentNavigation";
import { AuthenticatedDocumentImage, StructuredDocumentTable, forceLeftAlignedStyle, hasAdjacentPreviousTable, sourceElementStyle, structuredBlockStyle, structuredTextHtml, usesLeftAlignedDocumentPresentation } from "../../../../components/StructuredDocumentPresentation";
import StructuredDocumentSheetView from "../../../../components/StructuredDocumentSheetView";
import StructuredDocumentEditor, { StructuredDocument } from "../../../../components/StructuredDocumentEditor";
import OriginalDocumentViewer from "../../../../components/OriginalDocumentViewer";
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

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
// Giữ implementation để có thể bật lại theo yêu cầu; hiện không hiển thị điểm vào trên UI.
const STRUCTURED_EDITING_ENABLED = false;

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

export default function AdminDocumentDetailPage({ params, searchParams }: { params: { documentId: string }; searchParams?: { embedded?: string; focus?: string } }) {
  const { documentId } = params;
  const embedded = searchParams?.embedded === "viewer";
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<"INFO" | "ORIGINAL" | "TEXT" | "SUMMARY" | "AUDIO" | "QA">("TEXT");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<StructuredDocument | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draftDocument, setDraftDocument] = useState<StructuredDocument | null>(null);
  const [documentHighlight, setDocumentHighlight] = useState("");
  const [linkMode, setLinkMode] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const [showRelationForm, setShowRelationForm] = useState(false);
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

  async function load() {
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
  useEffect(() => { if (viewMode !== "TEXT") setShowRelationForm(false); }, [viewMode]);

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
    setError("");
    setBusy(true);
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    
    let targetDocumentId: string | null = null;
    let targetUrl: string | null = null;
    if (linkMode === "INTERNAL") {
      const targetDocumentName = form.get("target_document_name") as string;
      const targetDocument = allDocs.find(d => `${d.title} ${d.document_code ? `(${d.document_code})` : ""}` === targetDocumentName);
      if (!targetDocument) {
        setError("Không tìm thấy tài liệu nội bộ. Vui lòng chọn từ danh sách.");
        setBusy(false);
        return;
      }
      targetDocumentId = targetDocument.id;
    } else {
      const inputUrl = String(form.get("target_url") ?? "").trim();
      targetUrl = /^https?:\/\//i.test(inputUrl) ? inputUrl : `https://${inputUrl}`;
    }

    let relation_type = form.get("relation_type_name") as string;
    if (relation_type === "Tham chiếu (REFERENCES)") relation_type = "REFERENCES";
    else if (relation_type === "Thay thế (REPLACES)") relation_type = "REPLACES";
    else if (relation_type === "Đính kèm/Biểu mẫu (ATTACHMENT)") relation_type = "ATTACHMENT";
    else if (relation_type === "Liên quan (RELATED)") relation_type = "RELATED";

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
      setShowRelationForm(false);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeRelation(id: string) {
    if (!confirm("Bạn có chắc muốn xóa liên kết này?")) return;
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

  function cancelEditing() {
    if (!confirm("Hủy các thay đổi chưa lưu?")) return;
    setDraftDocument(null);
    setIsEditing(false);
  }

  function renderStructuredContent() {
    const forceLeftAlign = usesLeftAlignedDocumentPresentation(doc?.file_type);

    if (!structuredDoc || !structuredDoc.pages) {
      const text = rawText || "Không có văn bản thô cho tài liệu này.";
      return <div data-search-document-content style={{ whiteSpace: "pre-wrap", padding: "1.25rem", fontFamily: "Arial, Helvetica, sans-serif", fontSize: "16px", lineHeight: 1.7, textAlign: "left" }} dangerouslySetInnerHTML={{ __html: highlightSearchPhrase(escapeHtmlText(text), activeHighlight) }} />;
    }

    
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


    const renderPages = (pages: StructuredDocument["pages"]) => {
    const allElements: any[] = [];
    pages.forEach((page) => {
      allElements.push(...page.elements.map((element) => ({ ...element, __pageNumber: page.pageNumber, __sourceElementIds: [element.id] })));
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
    <AdminLayout title={doc ? doc.title : "Đang tải..."} activePath="/admin/documents" hideTitle={true}>
      <div className="document-detail-toolbar"><a href="/admin/documents"><AnimatedIcon name="arrow" direction="left" size={20} /> Quay lại trang tài liệu</a>{doc && <div className="document-detail-actions"><DocumentShareDialog apiBase={apiBase} documentId={doc.id} token={token} canCreatePublic={doc.status === "READY"} /><DocumentBookmarkButton documentId={doc.id} title={doc.title} bookmarked={bookmarks.bookmarkedIds.has(doc.id)} busy={bookmarks.busyId === doc.id} onToggle={bookmarks.toggle} /></div>}</div>
      {error && <p style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", border: "1px solid #ef4444", marginBottom: "24px" }}>{error}</p>}
      {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
      
      <div style={{ display: "grid", gridTemplateColumns: isEditing || viewMode !== "ORIGINAL" ? "minmax(0, 1fr)" : "minmax(0, 1fr) 400px", gap: "24px", alignItems: "start" }}>
        
        {/* Cột trái: Thông tin chung & Nội dung */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {doc ? (
            <section className="card">
              <h2 style={{ fontSize: "1.2rem", borderBottom: "1px solid var(--ws-line, #334155)", paddingBottom: "16px", margin: "0 0 16px 0" }}>Thông tin chung</h2>
              
              <div>
                <strong style={{ display: "block", fontSize: "1.1rem", marginBottom: "4px", color: "var(--ws-text, white)" }}>{doc.title}</strong>
                <span style={{ color: "var(--ws-muted, #94a3b8)" }}>{doc.document_code ?? "Không có mã"} · {doc.access_level}</span>
              </div>

              <div style={{ marginTop: "24px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button className={viewMode === "INFO" ? "btn-action" : "btn-secondary"} disabled={isEditing} onClick={() => setViewMode("INFO")}>Thông tin</button>
                {doc.status === "READY" && (
                  <>
                    {doc.file_type === "PDF" && (
                      <button className={viewMode === "ORIGINAL" ? "btn-action" : "btn-secondary"} disabled={isEditing} onClick={() => { setDocumentHighlight(""); setViewMode("ORIGINAL"); }}>Bản gốc</button>
                    )}
                    <button className={viewMode === "TEXT" ? "btn-action" : "btn-secondary"} onClick={() => setViewMode("TEXT")}>Nội dung</button>
                    <button className={viewMode === "AUDIO" ? "btn-action" : "btn-secondary"} disabled={isEditing} onClick={() => setViewMode("AUDIO")}>Âm thanh</button>
                    {doc.ai_summary_status !== "DISABLED" && (
                      <button className={viewMode === "SUMMARY" ? "btn-action" : "btn-secondary"} disabled={isEditing} onClick={() => setViewMode("SUMMARY")}>Tóm tắt</button>
                    )}
                    <button className={viewMode === "QA" ? "btn-action" : "btn-secondary"} disabled={isEditing} onClick={() => setViewMode("QA")}>Hỏi đáp</button>
                  </>
                )}
                <button className="btn-action" disabled={busy || doc.status !== "READY"} onClick={() => void download(doc.id, doc.original_file_name)}>Tải bản gốc</button>
              </div>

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

              {viewMode === "INFO" ? (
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
                 <DocumentAudioPlayer apiBase={apiBase} documentId={doc.id} title={doc.title} text={rawText} structuredDocument={structuredDoc} token={token} />
              ) : viewMode === "SUMMARY" ? (
                 <DocumentAiSummary document={doc} />
              ) : viewMode === "QA" ? (
                 <div className="document-question-tab document-question-tab--admin"><QuestionAnswerView admin documentScope={{ id: doc.id, title: doc.title }} /></div>
              ) : doc.status === "READY" ? (
                 viewMode === "ORIGINAL" ? (
                     <OriginalDocumentViewer apiBase={apiBase} documentId={doc.id} fileType={doc.file_type} title={doc.title} token={token} />
                 ) : (
                     <DocumentContentSearch contentReady documentTitle={doc.title} sources={documentSearchSources} onSearch={setDocumentHighlight} allowResultExpansion={!isSpreadsheetDocumentType(doc.file_type)}>
                       {renderStructuredContent()}
                     </DocumentContentSearch>
                 )
              ) : (
                 <p style={{ marginTop: "1rem", color: "var(--ws-muted, #94a3b8)" }}>Tài liệu chưa được xử lý hoặc không hỗ trợ xem trực tiếp trên trình duyệt. Vui lòng tải xuống để xem nội dung.</p>
              )}
            </section>
          ) : (
            <div style={{ color: "var(--ws-muted, #94a3b8)" }}>Đang tải dữ liệu tài liệu...</div>
          )}
        </div>

        {/* Cột phải: Thêm & Xem liên kết */}
        <div style={{ display: isEditing || viewMode === "AUDIO" || viewMode === "QA" ? "none" : "flex", flexDirection: "column", gap: "24px" }}>
          {viewMode === "TEXT" && !showRelationForm && (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="button" className="btn-action" aria-expanded="false" aria-controls="add-document-relation-form" onClick={() => { setError(""); setShowRelationForm(true); }}>Thêm liên kết</button>
            </div>
          )}

          {viewMode === "TEXT" && showRelationForm && <form id="add-document-relation-form" className="card" onSubmit={createRelation} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", borderBottom: "1px solid var(--ws-line, #334155)", paddingBottom: "16px", marginBottom: "16px" }}>
              <h2 style={{ fontSize: "1.2rem", margin: 0 }}>Thêm liên kết</h2>
              <button type="button" className="btn-secondary" style={{ width: "auto", margin: 0 }} onClick={() => { setError(""); setShowRelationForm(false); }}>Đóng</button>
            </div>
            
            <div style={{ display: "flex", gap: "12px" }}>
              <label><input type="radio" checked={linkMode === "INTERNAL"} onChange={() => setLinkMode("INTERNAL")} /> Tài liệu hệ thống</label>
              <label><input type="radio" checked={linkMode === "EXTERNAL"} onChange={() => setLinkMode("EXTERNAL")} /> URL Internet</label>
            </div>

            {linkMode === "INTERNAL" ? (
              <div>
                <label style={{ display: "block", marginBottom: "8px", color: "var(--ws-text, #cbd5e1)", fontSize: "0.9rem" }}>Tài liệu đích (Tìm kiếm theo tên hoặc mã)</label>
                <input style={{ width: "100%", padding: "10px", background: "var(--ws-canvas, #0f172a)", border: "1px solid var(--ws-line, #334155)", color: "var(--ws-text, white)", borderRadius: "6px" }} name="target_document_name" required list="target-docs-suggestions" placeholder="Gõ để tìm kiếm tài liệu..." autoComplete="off" />
                <datalist id="target-docs-suggestions">
                  {(allDocs || []).filter(d => d.id !== documentId).map(d => (
                    <option key={d.id} value={`${d.title} ${d.document_code ? `(${d.document_code})` : ""}`} />
                  ))}
                </datalist>
              </div>
            ) : (
              <div>
                <label style={{ display: "block", marginBottom: "8px", color: "var(--ws-text, #cbd5e1)", fontSize: "0.9rem" }}>URL tài liệu công khai</label>
                <input type="url" style={{ width: "100%", padding: "10px", background: "var(--ws-canvas, #0f172a)", border: "1px solid var(--ws-line, #334155)", color: "var(--ws-text, white)", borderRadius: "6px" }} name="target_url" required placeholder="https://example.com/document.pdf" autoComplete="off" />
              </div>
            )}
            
            <div>
              <label style={{ display: "block", marginBottom: "8px", color: "var(--ws-text, #cbd5e1)", fontSize: "0.9rem" }}>Loại liên kết</label>
              <input style={{ width: "100%", padding: "10px", background: "var(--ws-canvas, #0f172a)", border: "1px solid var(--ws-line, #334155)", color: "var(--ws-text, white)", borderRadius: "6px" }} name="relation_type_name" required list="relation-suggestions" placeholder="Chọn loại liên kết..." autoComplete="off" />
              <datalist id="relation-suggestions">
                <option value="Tham chiếu (REFERENCES)" />
                <option value="Thay thế (REPLACES)" />
                <option value="Đính kèm/Biểu mẫu (ATTACHMENT)" />
                <option value="Liên quan (RELATED)" />
              </datalist>
            </div>
            
            <div>
              <label style={{ display: "block", marginBottom: "8px", color: "var(--ws-text, #cbd5e1)", fontSize: "0.9rem" }}>Từ khóa (Hệ thống đề xuất tự động)</label>
              <input style={{ width: "100%", padding: "10px", background: "var(--ws-canvas, #0f172a)", border: "1px solid var(--ws-line, #334155)", color: "var(--ws-text, white)", borderRadius: "6px" }} name="note" list="keyword-suggestions" maxLength={1000} placeholder="VD: 233/QĐ hoặc Kế hoạch phát động..." />
              <datalist id="keyword-suggestions">
                {extractedKeywords.map((kw, idx) => (
                  <option key={idx} value={kw} />
                ))}
              </datalist>
            </div>
            
            <button className="btn-action" disabled={busy} style={{ marginTop: "8px" }}>Tạo liên kết</button>
          </form>}
          
          <div className="card">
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
