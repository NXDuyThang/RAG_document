"use client";
import { useEffect, useState, FormEvent, useMemo } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import StructuredDocumentEditor, { StructuredDocument } from "../../../../components/StructuredDocumentEditor";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
// Giữ implementation để có thể bật lại theo yêu cầu; hiện không hiển thị điểm vào trên UI.
const STRUCTURED_EDITING_ENABLED = false;

interface Document { id: string; title: string; document_code: string | null; status: string; access_level: string; original_file_name: string; file_type: string; }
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

export default function AdminDocumentDetailPage({ params }: { params: { documentId: string } }) {
  const { documentId } = params;
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"PDF" | "TEXT">("PDF");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<StructuredDocument | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draftDocument, setDraftDocument] = useState<StructuredDocument | null>(null);
  const [linkMode, setLinkMode] = useState<"INTERNAL" | "EXTERNAL">("INTERNAL");
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";

  const extractedKeywords = useMemo(() => {
    if (!rawText) return [];
    const matches = rawText.match(/\d+[\/\-][A-ZĐa-zđ0-9\/\-]+/g);
    if (!matches) return [];
    return Array.from(new Set(matches)).filter(m => m.length > 4);
  }, [rawText]);

  const [allDocs, setAllDocs] = useState<Document[]>([]);

  async function load() {
    try {
      const [docRes, relRes] = await Promise.all([
        fetch(`${apiBase}/documents`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents/${documentId}/relations`, { headers: { authorization: `Bearer ${token}` } })
      ]);
      
      const docBody = await docRes.json();
      setAllDocs(docBody.data || []);
      const document = (docBody.data || []).find((d: Document) => d.id === documentId);
      if (document) {
        setDoc(document);
        if (document.status === "READY") {
            try {
              if (document.file_type === "PDF") {
                  const previewRes = await fetch(`${apiBase}/documents/${documentId}/download?inline=true`, { headers: { authorization: `Bearer ${token}` } });
                  if (previewRes.ok) {
                      const blob = await previewRes.blob();
                      setPreviewUrl(URL.createObjectURL(blob));
                  }
              } else {
                  setViewMode("TEXT");
              }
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
  useEffect(() => { return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); } }, [previewUrl]);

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

    if (!structuredDoc || !structuredDoc.pages) {
      return <div style={{ whiteSpace: "pre-wrap", padding: "1rem", fontFamily: "'Times New Roman', Times, serif", fontSize: "14px" }}>{rawText || "Không có văn bản thô cho tài liệu này."}</div>;
    }

    
    const containerStyle: React.CSSProperties = { 
      whiteSpace: "normal", 
      padding: "3rem", 
      background: "#fff", 
      borderRadius: "8px", 
      maxHeight: "85vh", 
      overflowY: "auto", 
      overflowX: "auto",
      border: "1px solid #e2e8f0",
      fontFamily: "'Times New Roman', Times, serif",
      fontSize: "14px",
      lineHeight: "1.6",
      color: "#1e293b",
      boxShadow: "0 1px 3px rgba(0,0,0,0.1)"
    };

    if (isEditing && draftDocument) return <StructuredDocumentEditor value={draftDocument} disabled={busy} onChange={setDraftDocument} />;

    function injectLinks(inputText: string) {
      if (!inputText) return "";
      let result = inputText;
      relations.forEach(({ relation, targetDocument }) => {
        const externalUrl = safeExternalUrl(relation.target_url);
        const href = targetDocument ? `/admin/documents/${targetDocument.id}` : externalUrl;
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
          result = result.replace(regex, `<a href="${escapeHtmlAttribute(href)}"${externalAttributes} style="color: #215a42; text-decoration: underline; font-weight: 500; background-color: #e3eee8; padding: 0 4px; border-radius: 4px;">$1</a>`);
        }
      });
      return result;
    }

    const escapeHtml = (unsafe: string) => unsafe.replace(/</g, '&lt;').replace(/>/g, '&gt;');


    const allElements: any[] = [];
    structuredDoc.pages.forEach((page: any) => {
        allElements.push(...page.elements);
    });

    const mergedElements: any[] = [];
    let lastTableIndex = -1;

    for (const el of allElements) {
       let clonedEl = { ...el, rows: el.rows ? [...el.rows] : undefined };

       if (clonedEl.type === "table" && clonedEl.rows && clonedEl.rows.length > 0) {
           if (lastTableIndex !== -1) {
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
                       } else {
                           prevTable.rows.push(...clonedEl.rows);
                       }
                       continue;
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
           const isBorderless = el.rows[0]?.length === 2 && el.rows.some((row: string[]) => 
               row.some(cell => 
                   /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM|Độc lập\s*-\s*Tự do|Nơi nhận|KT\.|TM\.|TL\.|CHỦ TỊCH|GIÁM ĐỐC|BỘ TRƯỞNG|_{5,}/i.test(cell)
               )
           );
           const borderStyle = isBorderless ? "none" : "1px solid #94a3b8";

           renderedElements.push(
             <div key={el.id} style={{ marginBottom: "1rem" }}>
               <table style={{ width: "100%", borderCollapse: "collapse" }}>
                 <tbody>
                   {el.rows.map((row: string[], rIdx: number) => (
                     <tr key={rIdx}>
                       {row.map((cell: string, cIdx: number) => (
                         <td key={cIdx} style={{ border: borderStyle, padding: isBorderless ? "4px 0" : "8px", verticalAlign: "top", whiteSpace: "pre-wrap" }} dangerouslySetInnerHTML={{ __html: injectLinks(escapeHtml(cell)) }} />
                       ))}
                     </tr>
                   ))}
                 </tbody>
               </table>
             </div>
           );
        } else {
           let text = el.text || "";
           let lines = text.split('\n');
           let paragraphs: string[] = [];
           let currentPara: string[] = [];

           for (let line of lines) {
             let trimmed = line.trim();
             if (!trimmed) {
                 if (currentPara.length > 0) { paragraphs.push(currentPara.join(' ')); currentPara = []; }
                 continue;
             }
             if (/^\d+$/.test(trimmed)) {
                 // Ignore isolated numbers (likely page numbers or PDF artifact)
                 continue;
             }
             
             let isNewPara = false;
             let isBulletOrNumber = trimmed.match(/^([-+*]\s*|->\s*|=>\s*|\d+[-.)]\s*|[IVX]+[-.)]\s*|[a-zA-Z][.)]\s*)/);
             let isAllUppercase = trimmed === trimmed.toUpperCase() && trimmed.length > 3 && !trimmed.match(/^[0-9\W]+$/);
             let prevTrimmed = currentPara.length > 0 ? (currentPara[currentPara.length - 1] || "").trim() : "";
             let previousLineEndedWithPunctuation = prevTrimmed.match(/[.:;!?]["”]?$/);
             let previousLineEndedWithComma = prevTrimmed.match(/,$/);
             let startsWithCapital = trimmed.match(/^[A-ZĐÁÀẢÃẠÂẤẦẨẪẬĂẮẰẲẴẶÊẾỀỂỄỆÔỐỒỔỖỘƠỚỜỞỠỢƯỨỪỬỮỰÍÌỈĨỊÚÙỦŨỤÝỲỶỸỴ"“(]/);
             let previousLineWasShort = prevTrimmed.length < 70; 
             let previousIsHeading = currentPara.length === 1 && prevTrimmed.length < 100 && prevTrimmed.match(/^([-+*]\s*|->\s*|=>\s*|\d+[-.)]\s*|[IVX]+[-.)]\s*|[a-zA-Z][.)]\s*)/) && previousLineEndedWithPunctuation;
             let prevIsAllUppercase = prevTrimmed === prevTrimmed.toUpperCase() && prevTrimmed.length > 3 && !prevTrimmed.match(/^[0-9\W]+$/);

             if (currentPara.length === 0) {
                 isNewPara = true;
             } else if (isBulletOrNumber || isAllUppercase) {
                 isNewPara = true;
             } else if (previousIsHeading || prevIsAllUppercase) {
                 isNewPara = true;
             } else if (startsWithCapital && previousLineWasShort && !previousLineEndedWithComma) {
                 isNewPara = true;
             }

             if (isNewPara && currentPara.length > 0) {
                 paragraphs.push(currentPara.join(' '));
                 currentPara = [];
             }
             currentPara.push(trimmed);
           }
           if (currentPara.length > 0) {
               paragraphs.push(currentPara.join(' '));
           }

           paragraphs.forEach((pText, pIdx) => {
             let escaped = escapeHtml(pText);
             escaped = escaped.replace(/“([^”]+)”/g, '<i>“$1”</i>').replace(/"([^"]+)"/g, '<i>"$1"</i>');
             const key = `${el.id}-${pIdx}`;
             const savedStyle: React.CSSProperties = {
               ...(el.style?.fontSize ? { fontSize: `${el.style.fontSize}px` } : {}),
               ...(el.style?.bold !== undefined ? { fontWeight: el.style.bold ? "bold" : "normal" } : {}),
               ...(el.style?.italic !== undefined ? { fontStyle: el.style.italic ? "italic" : "normal" } : {}),
               ...(el.style?.underline !== undefined ? { textDecoration: el.style.underline ? "underline" : "none" } : {}),
               ...(el.style?.alignment ? { textAlign: el.style.alignment } : {}),
             };
             
             if (el.type === "heading" || pText.match(/^([IVX]+[-.)]|\d+[-.)])\s*/)) {
                 renderedElements.push(<div key={key} style={{ fontWeight: "bold", marginTop: "1rem", marginBottom: "0.5rem", textAlign: "justify", ...savedStyle }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else if (pText.match(/^[a-z][.)]\s*/)) {
                 renderedElements.push(<div key={key} style={{ fontWeight: "bold", fontStyle: "italic", marginTop: "0.5rem", marginBottom: "0.5rem", textAlign: "justify", ...savedStyle }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else if (pText === pText.toUpperCase() && pText.length > 3 && !pText.match(/^[0-9\W]+$/)) {
                 renderedElements.push(<div key={key} style={{ textAlign: "center", fontWeight: "bold", marginTop: "1rem", marginBottom: "0.5rem", ...savedStyle }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else if (pText.match(/^([-+*]|->|=>)\s*/)) {
                 renderedElements.push(<div key={key} style={{ marginBottom: "0.5rem", textAlign: "justify", paddingLeft: "1.5rem", textIndent: "-1rem", ...savedStyle }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else {
                 renderedElements.push(<div key={key} style={{ marginBottom: "0.5rem", textAlign: "justify", ...savedStyle }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             }
           });
        }
      });

    return <div style={{ ...containerStyle, fontFamily: "'Times New Roman', Times, serif" }}>{renderedElements}</div>;
  }

  return (
    <AdminLayout title={doc ? doc.title : "Đang tải..."} activePath="/admin/documents" hideTitle={true}>
      {error && <p style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", border: "1px solid #ef4444", marginBottom: "24px" }}>{error}</p>}
      
      <div style={{ display: "grid", gridTemplateColumns: isEditing ? "minmax(0, 1fr)" : "minmax(0, 1fr) 400px", gap: "24px", alignItems: "start" }}>
        
        {/* Cột trái: Thông tin chung & Nội dung */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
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
                      <button className={viewMode === "PDF" ? "btn-action" : "btn-secondary"} disabled={isEditing} onClick={() => setViewMode("PDF")}>Xem bản gốc (PDF)</button>
                    )}
                    <button className={viewMode === "TEXT" ? "btn-action" : "btn-secondary"} onClick={() => setViewMode("TEXT")}>Xem văn bản (Có liên kết)</button>
                  </>
                )}
                <button className="btn-action" disabled={busy || doc.status !== "READY"} onClick={() => void download(doc.id, doc.original_file_name)}>Tải xuống nội dung</button>
              </div>

              {STRUCTURED_EDITING_ENABLED && viewMode === "TEXT" && structuredDoc && (
                <div style={{ marginTop: "12px", padding: "12px", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", background: "#0f172a", border: "1px solid #334155", borderRadius: "8px" }}>
                  {!isEditing ? (
                    <button type="button" className="btn-action" disabled={busy} onClick={startEditing}>Chỉnh sửa văn bản</button>
                  ) : (
                    <>
                      <button type="button" className="btn-action" disabled={busy} onClick={() => void saveEdits()}>{busy ? "Đang lưu..." : "Lưu thay đổi"}</button>
                      <button type="button" className="btn-secondary" disabled={busy} onClick={cancelEditing}>Hủy</button>
                    </>
                  )}
                  <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Phiên bản nội dung: {structuredDoc.revision ?? 0}</span>
                </div>
              )}

              {doc.status === "READY" ? (
                 viewMode === "PDF" && doc.file_type === "PDF" ? (
                     previewUrl ? (
                         <iframe src={previewUrl} style={{ width: "100%", height: "1000px", border: "1px solid #334155", borderRadius: "8px", marginTop: "16px", background: "#f8f9fa" }} title="Nội dung tài liệu" />
                     ) : (
                         <p style={{ marginTop: "1rem", color: "#94a3b8" }}>Đang tải bản xem trước...</p>
                     )
                 ) : (
                     <div style={{ marginTop: "16px" }}>{renderStructuredContent()}</div>
                 )
              ) : (
                 <p style={{ marginTop: "1rem", color: "#94a3b8" }}>Tài liệu chưa được xử lý hoặc không hỗ trợ xem trực tiếp trên trình duyệt. Vui lòng tải xuống để xem nội dung.</p>
              )}
            </section>
          ) : (
            <div style={{ color: "#94a3b8" }}>Đang tải dữ liệu tài liệu...</div>
          )}
        </div>

        {/* Cột phải: Thêm & Xem liên kết */}
        <div style={{ display: isEditing ? "none" : "flex", flexDirection: "column", gap: "24px" }}>
          <form className="card" onSubmit={createRelation} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h2 style={{ fontSize: "1.2rem", borderBottom: "1px solid #334155", paddingBottom: "16px", margin: "0 0 16px 0" }}>Thêm liên kết</h2>
            
            <div style={{ display: "flex", gap: "12px" }}>
              <label><input type="radio" checked={linkMode === "INTERNAL"} onChange={() => setLinkMode("INTERNAL")} /> Tài liệu hệ thống</label>
              <label><input type="radio" checked={linkMode === "EXTERNAL"} onChange={() => setLinkMode("EXTERNAL")} /> URL Internet</label>
            </div>

            {linkMode === "INTERNAL" ? (
              <div>
                <label style={{ display: "block", marginBottom: "8px", color: "#cbd5e1", fontSize: "0.9rem" }}>Tài liệu đích (Tìm kiếm theo tên hoặc mã)</label>
                <input style={{ width: "100%", padding: "10px", background: "#0f172a", border: "1px solid #334155", color: "white", borderRadius: "6px" }} name="target_document_name" required list="target-docs-suggestions" placeholder="Gõ để tìm kiếm tài liệu..." autoComplete="off" />
                <datalist id="target-docs-suggestions">
                  {(allDocs || []).filter(d => d.id !== documentId).map(d => (
                    <option key={d.id} value={`${d.title} ${d.document_code ? `(${d.document_code})` : ""}`} />
                  ))}
                </datalist>
              </div>
            ) : (
              <div>
                <label style={{ display: "block", marginBottom: "8px", color: "#cbd5e1", fontSize: "0.9rem" }}>URL tài liệu công khai</label>
                <input type="url" style={{ width: "100%", padding: "10px", background: "#0f172a", border: "1px solid #334155", color: "white", borderRadius: "6px" }} name="target_url" required placeholder="https://example.com/document.pdf" autoComplete="off" />
              </div>
            )}
            
            <div>
              <label style={{ display: "block", marginBottom: "8px", color: "#cbd5e1", fontSize: "0.9rem" }}>Loại liên kết</label>
              <input style={{ width: "100%", padding: "10px", background: "#0f172a", border: "1px solid #334155", color: "white", borderRadius: "6px" }} name="relation_type_name" required list="relation-suggestions" placeholder="Chọn loại liên kết..." autoComplete="off" />
              <datalist id="relation-suggestions">
                <option value="Tham chiếu (REFERENCES)" />
                <option value="Thay thế (REPLACES)" />
                <option value="Đính kèm/Biểu mẫu (ATTACHMENT)" />
                <option value="Liên quan (RELATED)" />
              </datalist>
            </div>
            
            <div>
              <label style={{ display: "block", marginBottom: "8px", color: "#cbd5e1", fontSize: "0.9rem" }}>Từ khóa (Hệ thống đề xuất tự động)</label>
              <input style={{ width: "100%", padding: "10px", background: "#0f172a", border: "1px solid #334155", color: "white", borderRadius: "6px" }} name="note" list="keyword-suggestions" maxLength={1000} placeholder="VD: 233/QĐ hoặc Kế hoạch phát động..." />
              <datalist id="keyword-suggestions">
                {extractedKeywords.map((kw, idx) => (
                  <option key={idx} value={kw} />
                ))}
              </datalist>
            </div>
            
            <button className="btn-action" disabled={busy} style={{ marginTop: "8px" }}>Tạo liên kết</button>
          </form>
          
          <div className="card">
            <h2 style={{ fontSize: "1.2rem", borderBottom: "1px solid #334155", paddingBottom: "16px", margin: "0 0 16px 0" }}>Các liên kết hiện có</h2>
            {relations.length === 0 && <p style={{ color: "#94a3b8" }}>Chưa có liên kết nào.</p>}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {relations.map(({ relation, targetDocument }) => {
                const isTarget = relation.target_document_id === documentId;
                const otherDoc = targetDocument;
                const dir = isTarget ? "⬅" : "➡";
                const displayTitle = otherDoc?.title ?? relation.note ?? relation.target_url ?? (isTarget ? relation.source_document_id : relation.target_document_id) ?? "Liên kết";
                const externalUrl = safeExternalUrl(relation.target_url);
                const href = externalUrl ?? (otherDoc ? `/admin/documents/${otherDoc.id}` : null);
                
                return (
                  <div key={relation.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #334155", paddingBottom: "16px" }}>
                    <div style={{ maxWidth: "80%" }}>
                      {href ? (
                        <a href={href} target={externalUrl ? "_blank" : undefined} rel={externalUrl ? "noopener noreferrer" : undefined} style={{ display: "block", color: "#60a5fa", marginBottom: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: "bold" }} title={displayTitle}>{displayTitle}</a>
                      ) : (
                        <strong style={{ display: "block", color: "white", marginBottom: "4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{displayTitle}</strong>
                      )}
                      <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>{relation.relation_type} {dir}</span>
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
