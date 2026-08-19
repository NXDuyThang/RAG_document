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
                  setRawText(textBody.data.text);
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
    const form = new FormData(e.currentTarget);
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
      e.currentTarget.reset();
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

  function renderTextWithLinks() {
    if (!rawText) return <p style={{ color: "#666" }}>Không có văn bản thô cho tài liệu này.</p>;
    let result = rawText.normalize("NFC");
    
    result = result.replace(/ +/g, ' ');
    result = result.replace(/ (?=\d+\.\s)/g, '\n\n'); 
    result = result.replace(/ (?=-\s)/g, '\n');
    result = result.replace(/ (?=Điều \d+)/gi, '\n\n');
    result = result.replace(/ (?=Chương [IVXLCDM]+)/gi, '\n\n');
    result = result.replace(/ (?=[a-z]\)\s)/gi, '\n');
    result = result.replace(/\n{3,}/g, '\n\n');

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
          result = result.replace(regex, `<a href="/admin/documents/${targetDocument.id}" style="color: #0056b3; text-decoration: underline; font-weight: 500; background-color: #e6f2ff; padding: 0 4px; border-radius: 4px;">$1</a>`);
        }
      }
    });

    const containerStyle: React.CSSProperties = { 
      whiteSpace: "pre-wrap", 
      padding: "2rem", 
      background: "#fff", 
      borderRadius: "8px", 
      maxHeight: "800px", 
      overflowY: "auto", 
      border: "1px solid #e2e8f0",
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      fontSize: "16px",
      lineHeight: "1.8",
      color: "#1e293b",
      boxShadow: "0 1px 3px rgba(0,0,0,0.1)"
    };

    return <div style={containerStyle} dangerouslySetInnerHTML={{ __html: result }} />;
  }

  return (
    <main className="admin">
      <header>
        <p className="eyebrow">QUẢN TRỊ</p>
        <h1>{doc ? doc.title : "Đang tải..."}</h1>
        <nav className="admin-nav">
          <a href="/admin/documents">Quay lại danh sách</a>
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
                 <div style={{ marginTop: "1rem" }}>{renderTextWithLinks()}</div>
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
