"use client";
import { useEffect, useState, use } from "react";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

interface Document { id: string; title: string; document_code: string | null; status: string; access_level: string; original_file_name: string; file_type: string; }
interface Relation { id: string; source_document_id: string; target_document_id: string; relation_type: string; note?: string; target_document?: Document; }

export default function DocumentDetailPage({ params }: { params: { documentId: string } }) {
  const { documentId } = params;
  const [doc, setDoc] = useState<Document | null>(null);
  const [relations, setRelations] = useState<{ relation: Relation, targetDocument: Document }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"PDF" | "TEXT">("PDF");
  const [rawText, setRawText] = useState<string>("");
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
              setRawText(textBody.data.text);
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

  const groupBy = (type: string) => relations.filter(r => r.relation.relation_type === type);

  function renderTextWithLinks() {
    if (!rawText) return <p style={{ color: "#666" }}>Không có văn bản thô cho tài liệu này.</p>;
    let result = rawText.normalize("NFC");

    // Normalize spaces
    result = result.replace(/ +/g, ' ');

    // Paragraph breaks for common list and section patterns
    result = result.replace(/ (?=\d+\.\s)/g, '\n\n');
    result = result.replace(/ (?=-\s)/g, '\n');
    result = result.replace(/ (?=Điều \d+)/gi, '\n\n');
    result = result.replace(/ (?=Chương [IVXLCDM]+)/gi, '\n\n');
    result = result.replace(/ (?=[a-z]\)\s)/gi, '\n');

    // Normalize newlines (max 2)
    result = result.replace(/\n{3,}/g, '\n\n');

    relations.forEach(({ relation, targetDocument }) => {
      if (targetDocument) {
        // Priority 1: Exact text specified by Admin in the 'note' field
        // Priority 2: Document Code
        // Priority 3: Document Title
        const matchText = relation.note || targetDocument.document_code || targetDocument.title;

        if (matchText) {
          const normalizedMatchText = matchText.normalize("NFC");
          
          // Ultra-robust matching: ignore all spaces in user input and PDF text
          const chars = Array.from(normalizedMatchText.replace(/\s+/g, ''));
          const regexParts = chars.map(c => {
            if (/[.*+?^${}()|[\]\\]/.test(c)) return '\\' + c;
            if (c === '-') return '[-–—]';
            return c;
          });
          const flexibleCode = regexParts.join('\\s*');
          
          const regex = new RegExp(`(${flexibleCode})`, "gi");
          result = result.replace(regex, `<a href="/documents/${targetDocument.id}" style="color: #0056b3; text-decoration: underline; font-weight: 500; background-color: #e6f2ff; padding: 0 4px; border-radius: 4px;">$1</a>`);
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
        <p className="eyebrow">TÀI LIỆU</p>
        <h1>{doc ? doc.title : "Đang tải..."}</h1>
        <nav className="admin-nav">
          <a href="/documents">Quay lại danh sách</a>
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

      {relations.length > 0 && (
        <section className="grid">
          <div className="card list">
            <h2>Tài liệu tham chiếu (REFERENCES)</h2>
            {groupBy("REFERENCES").map(({ relation, targetDocument }) => (
              <article key={relation.id}>
                <div>
                  <strong>{targetDocument?.title ?? "N/A"}</strong>
                  <span>Mã: {targetDocument?.document_code ?? "N/A"}</span>
                </div>
                <a href={`/documents/${targetDocument?.id}`}>Xem chi tiết</a>
              </article>
            ))}
            {groupBy("REFERENCES").length === 0 && <p>Không có tài liệu tham chiếu.</p>}
          </div>

          <div className="card list">
            <h2>Thay thế (REPLACES)</h2>
            {groupBy("REPLACES").map(({ relation, targetDocument }) => (
              <article key={relation.id}>
                <div>
                  <strong>{targetDocument?.title ?? "N/A"}</strong>
                  <span>Mã: {targetDocument?.document_code ?? "N/A"}</span>
                </div>
                <a href={`/documents/${targetDocument?.id}`}>Xem chi tiết</a>
              </article>
            ))}
            {groupBy("REPLACES").length === 0 && <p>Không có tài liệu thay thế.</p>}
          </div>

          <div className="card list">
            <h2>Biểu mẫu/đính kèm (ATTACHMENT)</h2>
            {groupBy("ATTACHMENT").map(({ relation, targetDocument }) => (
              <article key={relation.id}>
                <div>
                  <strong>{targetDocument?.title ?? "N/A"}</strong>
                  <span>Mã: {targetDocument?.document_code ?? "N/A"}</span>
                </div>
                <a href={`/documents/${targetDocument?.id}`}>Xem chi tiết</a>
              </article>
            ))}
            {groupBy("ATTACHMENT").length === 0 && <p>Không có biểu mẫu/đính kèm.</p>}
          </div>

          <div className="card list">
            <h2>Liên quan (RELATED)</h2>
            {groupBy("RELATED").map(({ relation, targetDocument }) => (
              <article key={relation.id}>
                <div>
                  <strong>{targetDocument?.title ?? "N/A"}</strong>
                  <span>Mã: {targetDocument?.document_code ?? "N/A"}</span>
                </div>
                <a href={`/documents/${targetDocument?.id}`}>Xem chi tiết</a>
              </article>
            ))}
            {groupBy("RELATED").length === 0 && <p>Không có tài liệu liên quan.</p>}
          </div>
        </section>
      )}
    </main>
  );
}
