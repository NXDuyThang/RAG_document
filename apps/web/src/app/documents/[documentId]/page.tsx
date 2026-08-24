"use client";
import { useEffect, useState } from "react";
import UserLayout from "../../../components/UserLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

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

export default function DocumentDetailPage({ params }: { params: { documentId: string } }) {
  const { documentId } = params;
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document | null }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"PDF" | "TEXT">("PDF");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<any>(null);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";





  async function load() {
    try {
      const [docRes, relRes] = await Promise.all([
        fetch(`${apiBase}/documents`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents/${documentId}/relations`, { headers: { authorization: `Bearer ${token}` } })
      ]);

      if (!docRes.ok) throw new Error("Không có quyền tải tài liệu này.");

      const docBody = await docRes.json();
      const document = docBody.data.find((d: Document) => d.id === documentId);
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
  useEffect(() => { return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); } }, [previewUrl]);

  async function download(id: string, name: string) {
    setBusy(true);
    const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
    URL.revokeObjectURL(url); setBusy(false);
  }

  function renderStructuredContent() {
    if (!structuredDoc || !structuredDoc.pages) {
      return <div style={{ whiteSpace: "pre-wrap", padding: "1rem", fontFamily: "'Times New Roman', Times, serif", fontSize: "14px" }}>{rawText || "Không có văn bản thô cho tài liệu này."}</div>;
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

    const escapeHtml = (unsafe: string) => unsafe.replace(/</g, '&lt;').replace(/>/g, '&gt;');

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
           renderedElements.push(
             <div key={el.id} style={{ marginBottom: "1rem" }}>
               <table style={{ width: "100%", borderCollapse: "collapse" }}>
                 <tbody>
                   {el.rows.map((row: string[], rIdx: number) => (
                     <tr key={rIdx}>
                       {row.map((cell: string, cIdx: number) => (
                         <td key={cIdx} style={{ border: "1px solid #94a3b8", padding: "8px", verticalAlign: "top", whiteSpace: "pre-wrap" }} dangerouslySetInnerHTML={{ __html: injectLinks(escapeHtml(cell)) }} />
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
    <UserLayout title={doc ? doc.title : "Đang tải..."} activePath="/documents" hideTitle={true}>
      {error && <p style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", border: "1px solid #ef4444", marginBottom: "24px" }}>{error}</p>}
      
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
                    <button className={viewMode === "PDF" ? "btn-action" : "btn-secondary"} onClick={() => setViewMode("PDF")}>Xem bản gốc (PDF)</button>
                  )}
                  <button className={viewMode === "TEXT" ? "btn-action" : "btn-secondary"} onClick={() => setViewMode("TEXT")}>Xem văn bản (Có liên kết)</button>
                </>
              )}
              <button className="btn-action" disabled={busy || doc.status !== "READY"} onClick={() => void download(doc.id, doc.original_file_name)}>Tải xuống nội dung</button>
            </div>

            {doc.status === "READY" ? (
                viewMode === "PDF" && doc.file_type === "PDF" ? (
                   previewUrl ? (
                       <iframe src={previewUrl || undefined} style={{ width: "100%", height: "1000px", border: "1px solid #334155", borderRadius: "8px", marginTop: "16px", background: "#f8f9fa" }} title="Nội dung tài liệu" />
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
