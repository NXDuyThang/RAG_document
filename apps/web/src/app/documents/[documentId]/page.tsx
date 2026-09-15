"use client";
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

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

interface Document { id: string; title: string; document_code: string | null; status: string; access_level: string; original_file_name: string; file_type: string; ai_summary?: string | null; ai_summary_status?: "PENDING" | "READY" | "FAILED" | "DISABLED"; }
interface Relation { id: string; source_document_id: string; target_document_id: string | null; target_url: string | null; relation_type: string; note?: string; target_document?: Document; }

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

export default function DocumentDetailPage({ params, searchParams }: { params: { documentId: string }; searchParams?: { embedded?: string } }) {
  const { documentId } = params;
  const embedded = searchParams?.embedded === "viewer";
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<"ORIGINAL" | "TEXT" | "SUMMARY">("TEXT");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<any>(null);
  const [documentHighlight, setDocumentHighlight] = useState("");
  const searchNavigation = useSearchDocumentNavigation(documentId, viewMode === "TEXT" && Boolean(structuredDoc));
  const activeHighlight = documentHighlight || searchNavigation.activeItem?.highlight || "";
  const documentSearchSources = useMemo(() => buildDocumentSearchSources(structuredDoc, rawText), [rawText, structuredDoc]);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const bookmarks = useDocumentBookmarks(apiBase, token);





  async function load() {
    try {
      const [docRes, relRes] = await Promise.all([
        fetch(`${apiBase}/documents/${documentId}`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents/${documentId}/relations`, { headers: { authorization: `Bearer ${token}` } })
      ]);

      if (!docRes.ok) throw new Error("Không có quyền tải tài liệu này.");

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

  async function download(id: string, name: string) {
    setBusy(true);
    const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
    URL.revokeObjectURL(url); setBusy(false);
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
        const href = targetDocument ? `/documents/${targetDocument.id}` : externalUrl;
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
        result = result.replace(regex, `<a href="${escapeHtmlAttribute(href)}"${externalAttributes} style="color: #215a42; text-decoration: underline; font-weight: 500; background-color: #e3eee8; padding: 0 4px; border-radius: 4px;">$1</a>`);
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
      <div className="document-detail-toolbar"><a href="/documents">← Quay lại trang tài liệu</a>{doc && <DocumentBookmarkButton documentId={doc.id} title={doc.title} bookmarked={bookmarks.bookmarkedIds.has(doc.id)} busy={bookmarks.busyId === doc.id} onToggle={bookmarks.toggle} />}</div>
      {error && <p style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", border: "1px solid #ef4444", marginBottom: "24px" }}>{error}</p>}
      {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
      
      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
        
        {/* Thông tin chung & Nội dung */}
        {doc ? (
          <section className="card">
            <h2 style={{ fontSize: "1.2rem", borderBottom: "1px solid #334155", paddingBottom: "16px", margin: "0 0 16px 0" }}>Thông tin chung</h2>
            
            <div>
              <strong style={{ display: "block", fontSize: "1.1rem", marginBottom: "4px", color: "white" }}>{doc.title}</strong>
              <span style={{ color: "#94a3b8" }}>{doc.document_code ?? "Không có mã"} · {doc.access_level}</span>
            </div>

            <div style={{ marginTop: "24px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {doc.status === "READY" && (
                <>
                  {doc.file_type === "PDF" && (
                    <button className={viewMode === "ORIGINAL" ? "btn-action" : "btn-secondary"} onClick={() => { setDocumentHighlight(""); setViewMode("ORIGINAL"); }}>Xem văn bản gốc</button>
                  )}
                  <button className={viewMode === "TEXT" ? "btn-action" : "btn-secondary"} onClick={() => setViewMode("TEXT")}>Xem văn bản có liên kết</button>
                  {doc.ai_summary_status !== "DISABLED" && (
                    <button className={viewMode === "SUMMARY" ? "btn-action" : "btn-secondary"} onClick={() => setViewMode("SUMMARY")}>Xem văn bản tóm tắt do AI tạo</button>
                  )}
                </>
              )}
              <button className="btn-action" disabled={busy || doc.status !== "READY"} onClick={() => void download(doc.id, doc.original_file_name)}>Tải xuống nội dung</button>
            </div>

            {viewMode === "SUMMARY" ? (
                <DocumentAiSummary document={doc} />
            ) : doc.status === "READY" ? (
                viewMode === "ORIGINAL" ? (
                   <div className="linked-document-presentation">
                     <OriginalDocumentViewer apiBase={apiBase} documentId={doc.id} fileType={doc.file_type} title={doc.title} token={token} />
                     <aside className="document-relation-rail" aria-label="Tài liệu liên quan">
                       <strong>Tài liệu liên quan</strong>
                       {relations.length === 0 && <span>Chưa có liên kết.</span>}
                       {relations.map(({ relation, targetDocument }) => {
                         const isTarget = relation.target_document_id === documentId;
                         const externalUrl = safeExternalUrl(relation.target_url);
                         const displayTitle = targetDocument?.title ?? relation.note ?? relation.target_url ?? (isTarget ? relation.source_document_id : relation.target_document_id) ?? "Liên kết";
                         const href = externalUrl ?? `/documents/${targetDocument?.id || (isTarget ? relation.source_document_id : relation.target_document_id)}`;
                         return <a key={relation.id} href={href} target={externalUrl ? "_blank" : undefined} rel={externalUrl ? "noopener noreferrer" : undefined}>
                           <span>{displayTitle}</span>
                           <small>{relation.relation_type} {isTarget ? "⬅" : "➡"}</small>
                         </a>;
                       })}
                     </aside>
                   </div>
               ) : (
                   <DocumentContentSearch contentReady documentTitle={doc.title} sources={documentSearchSources} onSearch={setDocumentHighlight} allowResultExpansion={!isSpreadsheetDocumentType(doc.file_type)}>
                     {renderStructuredContent()}
                   </DocumentContentSearch>
               )
            ) : (
               <p style={{ marginTop: "1rem", color: "#94a3b8" }}>Tài liệu chưa được xử lý hoặc không hỗ trợ xem trực tiếp trên trình duyệt. Vui lòng tải xuống để xem nội dung.</p>
            )}
          </section>
        ) : (
          <div style={{ color: "#94a3b8" }}>Đang tải dữ liệu tài liệu...</div>
        )}

        {/* Các liên kết hiện có */}
        <div className="card">
          <h2 style={{ fontSize: "1.2rem", borderBottom: "1px solid #334155", paddingBottom: "16px", margin: "0 0 16px 0" }}>Các liên kết tài liệu</h2>
          {relations.length === 0 && <p style={{ color: "#94a3b8" }}>Tài liệu này chưa có liên kết nào.</p>}
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "16px" }}>
            {relations.map(({ relation, targetDocument }) => {
              const isTarget = relation.target_document_id === documentId;
              const otherDoc = targetDocument;
              const dir = isTarget ? "⬅" : "➡";
              const externalUrl = safeExternalUrl(relation.target_url);
              const isExternal = !relation.target_document_id && Boolean(externalUrl);
              const displayTitle = otherDoc?.title ?? relation.note ?? relation.target_url ?? (isTarget ? relation.source_document_id : relation.target_document_id) ?? "Liên kết";
              const href = isExternal ? externalUrl! : `/documents/${otherDoc?.id || (isTarget ? relation.source_document_id : relation.target_document_id)}`;
              
              return (
                <a key={relation.id} href={href} target={isExternal ? "_blank" : undefined} rel={isExternal ? "noopener noreferrer" : undefined} style={{ display: "block", textDecoration: "none", background: "#0f172a", border: "1px solid #334155", padding: "16px", borderRadius: "8px", transition: "border-color 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.borderColor = "#2563eb"} onMouseLeave={(e) => e.currentTarget.style.borderColor = "#334155"}>
                  <strong style={{ display: "block", color: "white", marginBottom: "8px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={displayTitle}>{displayTitle}</strong>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8", fontSize: "0.85rem" }}>
                    <span>{relation.relation_type} {dir}</span>
                    {otherDoc?.document_code && <span>{otherDoc.document_code}</span>}
                  </div>
                </a>
              );
            })}
          </div>
        </div>
        
      </div>
    </UserLayout>
  );
}
