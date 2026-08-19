"use client";
import { useEffect, useState } from "react";
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Document { id: string; title: string; document_code: string | null; original_file_name: string; file_size: number; status: string; access_level: string; category_id: string; department_id: string; }
export default function DocumentsPage() { const [documents, setDocuments] = useState<Document[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  async function load() { const response = await fetch(`${apiBase}/documents`, { headers: { authorization: `Bearer ${token}` } }); if (!response.ok) { setError("Không thể tải danh sách tài liệu."); return; } const body = await response.json() as { data: Document[] }; setDocuments(body.data); }
  // The token is captured once for this page session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);
  async function download(id: string, name: string) { setBusy(true); const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } }); if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; } const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url); setBusy(false); }
  return <main className="admin"><header><p className="eyebrow">KHO TÀI LIỆU</p><h1>Tài liệu được phép truy cập</h1><nav className="admin-nav"><a href="/documents">Tài liệu</a><a href="/">Đăng xuất</a></nav></header>{error && <p className="error">{error}</p>}<section className="card list">{documents.length === 0 && <p>Chưa có tài liệu READY trong quyền của bạn.</p>}{documents.map((item) => <article key={item.id}><div><strong><a href={`/documents/${item.id}`}>{item.title}</a></strong><span>{item.document_code ?? "Không có mã"} · {item.access_level} · {item.status}</span></div><button className="secondary" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)}>Tải xuống</button></article>)}</section></main>;
}
