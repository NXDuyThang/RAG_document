"use client";
import { useEffect, useState, FormEvent, useMemo } from "react";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

interface Document { id: string; title: string; document_code: string | null; status: string; access_level: string; original_file_name: string; file_type: string; }
interface Relation { id: string; source_document_id: string; target_document_id: string; relation_type: string; note?: string; target_document?: Document; }

export default function AdminDocumentDetailPage({ params }: { params: { documentId: string } }) {
  const { documentId } = params;
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"PDF" | "TEXT">("PDF");
  const [rawText, setRawText] = useState<string>("");
  const [structuredDoc, setStructuredDoc] = useState<any>(null);
  const [newRelation, setNewRelation] = useState({ target_document_id: "", relation_type: "REFERENCES", note: "" });
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";

  const extractedKeywords = useMemo(() => {
    if (!rawText) return [];
    const matches = rawText.match(/\d+[\/\-][A-ZĐa-zđ0-9\/\-]+/g);
    if (!matches) return [];
    return Array.from(new Set(matches)).filter(m => m.length > 4);
  }, [rawText]);

  async function load() {
    try {
      const [docRes, relRes] = await Promise.all([
        fetch(`${apiBase}/documents`, { headers: { authorization: `Bearer ${token}` } }),
        fetch(`${apiBase}/documents/${documentId}/relations`, { headers: { authorization: `Bearer ${token}` } })
      ]);
      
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
    const target_document_id = form.get("target_document_id") as string;
    const relation_type = form.get("relation_type") as string;
    const note = form.get("note") as string;
    
    try {
      const res = await fetch(`${apiBase}/documents/${documentId}/relations`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ target_document_id, relation_type, note })
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error?.message || "Tạo liên kết thất bại");
      }
      formEl.reset();
      setNewRelation({ target_document_id: "", relation_type: "REFERENCES", note: "" });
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

  function renderStructuredContent() {
    if (!structuredDoc || !structuredDoc.pages) {
      return <div style={{ whiteSpace: "pre-wrap", padding: "1rem", fontFamily: "'Times New Roman', Times, serif", fontSize: "18px" }}>{rawText || "Không có văn bản thô cho tài liệu này."}</div>;
    }

    function injectLinks(inputText: string) {
      if (!inputText) return "";
      let result = inputText;
      relations.forEach(({ relation, targetDocument }) => {
        if (targetDocument) {
          const matchText = relation.note || targetDocument.document_code || targetDocument.title;
          if (matchText) {
            const normalizedMatchText = matchText.normalize("NFC");
            const chars = Array.from(normalizedMatchText.replace(/\s+/g, ''));
            const regexParts = chars.map(c => {
              if (/[.*+?^${}()|[\]\\]/.test(c)) return '\\' + c;
              if (c === '-') return '[-–—]';
              return c;
            });
            const flexibleCode = regexParts.join('\\s*');
            const regex = new RegExp(`(${flexibleCode})`, "gi");
            result = result.replace(regex, `<a href="/admin/documents/${targetDocument.id}" style="color: #215a42; text-decoration: underline; font-weight: 500; background-color: #e3eee8; padding: 0 4px; border-radius: 4px;">$1</a>`);
          }
        }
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
      fontSize: "18px",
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
             
             if (el.type === "heading" || pText.match(/^([IVX]+[-.)]|\d+[-.)])\s*/)) {
                 renderedElements.push(<div key={key} style={{ fontWeight: "bold", marginTop: "1rem", marginBottom: "0.5rem", textAlign: "justify" }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else if (pText.match(/^[a-z][.)]\s*/)) {
                 renderedElements.push(<div key={key} style={{ fontWeight: "bold", fontStyle: "italic", marginTop: "0.5rem", marginBottom: "0.5rem", textAlign: "justify" }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else if (pText === pText.toUpperCase() && pText.length > 3 && !pText.match(/^[0-9\W]+$/)) {
                 renderedElements.push(<div key={key} style={{ textAlign: "center", fontWeight: "bold", marginTop: "1rem", marginBottom: "0.5rem" }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else if (pText.match(/^([-+*]|->|=>)\s*/)) {
                 renderedElements.push(<div key={key} style={{ marginBottom: "0.5rem", textAlign: "justify", paddingLeft: "1.5rem", textIndent: "-1rem" }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             } else {
                 renderedElements.push(<div key={key} style={{ marginBottom: "0.5rem", textAlign: "justify" }} dangerouslySetInnerHTML={{ __html: injectLinks(escaped) }} />);
             }
           });
        }
      });

    return <div style={{ ...containerStyle, fontFamily: "'Times New Roman', Times, serif" }}>{renderedElements}</div>;
  }

  return (
    <main className="admin">
      <header>
        <p className="eyebrow">QUẢN TRỊ</p>
        <h1>{doc ? doc.title : "Đang tải..."}</h1>
        <nav className="admin-nav">
          <a href="/admin/users">Tài khoản</a>
          <a href="/admin/departments">Phòng ban</a>
          <a href="/admin/categories">Danh mục</a>
          <a href="/admin/documents">Tài liệu</a>
          <a href="#" onClick={(e) => { e.preventDefault(); sessionStorage.removeItem("access_token"); window.location.href = "/"; }}>Đăng xuất</a>
        </nav>
      </header>
      {error && <p className="error">{error}</p>}
      
      {doc && (
        <section className="card list" style={{ marginBottom: "2rem" }}>
          <h2>Thông tin chung</h2>
          <article>
            <div>
              <strong>{doc.title}</strong>
              <span>{doc.document_code ?? "Không có mã"} · {doc.access_level}</span>
            </div>
            <button className="primary" disabled={busy || doc.status !== "READY"} onClick={() => void download(doc.id, doc.original_file_name)}>Tải xuống nội dung</button>
          </article>

          {doc.status === "READY" && (
             <div style={{ marginTop: "1rem", display: "flex", gap: "10px" }}>
               {doc.file_type === "PDF" && (
                 <button className={viewMode === "PDF" ? "primary" : "secondary"} onClick={() => setViewMode("PDF")}>Xem bản gốc (PDF)</button>
               )}
               <button className={viewMode === "TEXT" ? "primary" : "secondary"} onClick={() => setViewMode("TEXT")}>Xem văn bản (Có liên kết)</button>
             </div>
          )}

          {doc.status === "READY" ? (
             viewMode === "PDF" && doc.file_type === "PDF" ? (
                 previewUrl ? (
                     <iframe src={previewUrl} style={{ width: "100%", height: "800px", border: "1px solid #ddd", borderRadius: "8px", marginTop: "1rem" }} title="Nội dung tài liệu" />
                 ) : (
                     <p style={{ marginTop: "1rem", color: "#666" }}>Đang tải bản xem trước...</p>
                 )
             ) : (
                 <div style={{ marginTop: "1rem" }}>{renderStructuredContent()}</div>
             )
          ) : (
             <p style={{ marginTop: "1rem", color: "#666" }}>Tài liệu chưa được xử lý hoặc không hỗ trợ xem trực tiếp trên trình duyệt. Vui lòng tải xuống để xem nội dung.</p>
          )}
        </section>
      )}

      <section className="grid">
        <form className="card" onSubmit={createRelation}>
          <h2>Thêm liên kết</h2>
          <label>ID tài liệu đích (Bắt buộc lấy dãy 24 ký tự ở URL tài liệu kia)<input name="target_document_id" required placeholder="VD: 6a834d4c6e982c0f8ff9b806" /></label>
          <label>Loại liên kết
            <select name="relation_type">
              <option value="REFERENCES">Tham chiếu (REFERENCES)</option>
              <option value="REPLACES">Thay thế (REPLACES)</option>
              <option value="ATTACHMENT">Đính kèm/Biểu mẫu (ATTACHMENT)</option>
              <option value="RELATED">Liên quan (RELATED)</option>
            </select>
          </label>
          <label>Từ khóa cần bôi xanh (Hệ thống đã trích xuất sẵn một số từ khóa từ nội dung, vui lòng chọn hoặc tự nhập)
            <input name="note" list="keyword-suggestions" maxLength={1000} placeholder="VD: 233/QĐ hoặc Kế hoạch phát động..." />
          </label>
          <datalist id="keyword-suggestions">
            {extractedKeywords.map((kw, idx) => (
              <option key={idx} value={kw} />
            ))}
          </datalist>
          <button disabled={busy}>Tạo liên kết</button>
        </form>
        
        <div className="card list">
          <h2>Các liên kết hiện có</h2>
          {relations.length === 0 && <p>Chưa có liên kết nào.</p>}
          {relations.map(({ relation, targetDocument }) => {
            const isTarget = relation.target_document_id === documentId;
            const otherDoc = targetDocument;
            const dir = isTarget ? "⬅" : "➡";
            
            return (
              <article key={relation.id}>
                <div>
                  <strong>{otherDoc ? otherDoc.title : (isTarget ? relation.source_document_id : relation.target_document_id)}</strong>
                  <span>{relation.relation_type} {dir}</span>
                </div>
                <button className="secondary" onClick={() => void removeRelation(relation.id)}>Xóa</button>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
