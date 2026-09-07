"use client";

import { useCallback, useEffect, useState } from "react";
import DocumentFiltersPanel from "../../components/DocumentFiltersPanel";
import UserLayout from "../../components/UserLayout";
import { buildDocumentListQuery, DocumentListFilterValues, emptyDocumentListFilters } from "../../components/documentListFilters";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string; code: string }
interface Document { id: string; title: string; document_code: string | null; original_file_name: string; file_size: number; file_type: string; status: string; access_level: string }
interface Meta { page: number; limit: number; total: number; total_pages: number }

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [filters, setFilters] = useState<DocumentListFilterValues>(emptyDocumentListFilters);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";

  const loadDocuments = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${apiBase}/documents?${buildDocumentListQuery(filters, page)}`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      const body = await response.json() as { data: Document[]; meta: Meta };
      setDocuments(body.data); setMeta(body.meta);
    } catch { setError("Không thể tải danh sách tài liệu."); }
    finally { setBusy(false); }
  }, [filters, page, token]);

  useEffect(() => { void loadDocuments(); }, [loadDocuments]);
  useEffect(() => {
    void Promise.all([
      fetch(`${apiBase}/departments?status=ACTIVE`, { headers: { authorization: `Bearer ${token}` } }).then((response) => response.ok ? response.json() : Promise.reject()),
      fetch(`${apiBase}/categories?status=ACTIVE`, { headers: { authorization: `Bearer ${token}` } }).then((response) => response.ok ? response.json() : Promise.reject())
    ]).then(([departmentBody, categoryBody]) => { setDepartments(departmentBody.data ?? []); setCategories(categoryBody.data ?? []); }).catch(() => setError("Không thể tải dữ liệu bộ lọc."));
  }, [token]);

  async function download(id: string, name: string) {
    setBusy(true);
    const response = await fetch(`${apiBase}/documents/${id}/download`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) { setError("Bạn không có quyền tải tài liệu này."); setBusy(false); return; }
    const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = name; anchor.click(); URL.revokeObjectURL(url); setBusy(false);
  }

  return (
    <UserLayout title="Tài liệu được phép truy cập" count={meta.total} activePath="/documents">
      <div className="document-list-page">
        <DocumentFiltersPanel values={filters} departments={departments} categories={categories} busy={busy} onApply={(next) => { setPage(1); setFilters(next); }} onReset={() => { setPage(1); setFilters(emptyDocumentListFilters); }} />
        {error && <p className="error">{error}</p>}
        {!busy && documents.length === 0 && !error && <p className="document-empty">Không có tài liệu phù hợp trong quyền truy cập của bạn.</p>}
        <div className="grid-view">
          {documents.map((item) => (
            <div className="card" key={item.id}>
              <div className="card-actions"><button className="icon-btn" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)} title="Tải xuống">↓</button></div>
              <div className={`card-icon ${item.file_type === "PDF" ? "pdf" : item.file_type.startsWith("XLS") ? "xls" : "doc"}`}>{item.file_type}</div>
              <a href={`/documents/${item.id}`} className="card-title" title={item.title}>{item.title}</a>
              <div className="card-meta"><span>Mã: {item.document_code ?? "Không có"}</span><span>Quyền: <span className="badge active">{item.access_level}</span></span><span>{Math.round(item.file_size / 1024)} KB</span></div>
            </div>
          ))}
        </div>
        <div className="document-pagination"><button className="secondary" disabled={busy || page <= 1} onClick={() => setPage((current) => current - 1)}>Trang trước</button><span>Trang {meta.page} / {Math.max(meta.total_pages, 1)} · {meta.total} tài liệu</span><button className="secondary" disabled={busy || page >= meta.total_pages} onClick={() => setPage((current) => current + 1)}>Trang sau</button></div>
      </div>
    </UserLayout>
  );
}
