"use client";
import { useCallback, useEffect, useState } from "react";
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Document { id: string; title: string; document_code: string | null; original_file_name: string; file_size: number; status: string; access_level: string; category_id: string; department_id: string; }
import UserLayout from "../../components/UserLayout";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]); 
  const [error, setError] = useState(""); 
  const [busy, setBusy] = useState(false); 
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";

  const load = useCallback(async () => {
    const response = await fetch(`${apiBase}/documents`, { headers: { authorization: `Bearer ${token}` } }); 
    if (!response.ok) { setError("Không thể tải danh sách tài liệu."); return; } 
    const body = await response.json() as { data: Document[] }; 
    setDocuments(body.data); 
  }, [token]);
  
  useEffect(() => { void load(); }, [load]);
  
  async function download(id: string, name: string) { 
    setBusy(true); 
    const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } }); 
    if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; } 
    const blob = await response.blob(); 
    const url = URL.createObjectURL(blob); 
    const anchor = document.createElement("a"); 
    anchor.href = url; anchor.download = name; anchor.click(); 
    URL.revokeObjectURL(url); setBusy(false); 
  }
  
  return (
    <UserLayout title="Tài liệu được phép truy cập" count={documents.length} activePath="/documents">
      {error && <p style={{ padding: "12px", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", border: "1px solid #ef4444", marginBottom: "24px" }}>{error}</p>}
      
      {documents.length === 0 && !error && <p style={{ color: "#94a3b8" }}>Chưa có tài liệu READY trong quyền của bạn.</p>}
      
      <div className="grid-view">
        {documents.map((item) => (
          <div className="card" key={item.id}>
            <div className="card-actions">
              <button className="icon-btn" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)} title="Tải xuống">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              </button>
            </div>
            <div className="card-icon doc">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            </div>
            <a href={`/documents/${item.id}`} className="card-title" title={item.title}>{item.title}</a>
            <div className="card-meta">
              <span>Mã: {item.document_code ?? "Không có"}</span>
              <span>Quyền: <span className="badge active">{item.access_level}</span></span>
              <span>{Math.round(item.file_size / 1024)} KB</span>
            </div>
          </div>
        ))}
      </div>
    </UserLayout>
  );
}
