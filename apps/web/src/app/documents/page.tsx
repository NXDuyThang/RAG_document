"use client";

import AnimatedIcon from "../../components/AnimatedIcon";

import { useCallback, useEffect, useState } from "react";
import type { SearchResponse, SearchResultDto } from "@document-rag/contracts";
import DocumentFiltersPanel from "../../components/DocumentFiltersPanel";
import DocumentViewToggle from "../../components/DocumentViewToggle";
import RecentlyOpenedDocuments from "../../components/RecentlyOpenedDocuments";
import UserLayout from "../../components/UserLayout";
import { buildDocumentListQuery, buildDocumentSearchQuery, DocumentListFilterValues, emptyDocumentListFilters, readPersonalDocumentView } from "../../components/documentListFilters";
import { documentMasterDataPresentation } from "../../components/documentMasterDataPresentation";
import { formatDocumentDate, formatDocumentFileSize, readDocumentViewPreference, storeDocumentViewPreference, type DocumentViewMode } from "../../components/documentView";
import { documentFileTypePresentation } from "../../components/documentPresentation";
import DocumentBookmarkButton from "../../components/DocumentBookmarkButton";
import { useDocumentBookmarks } from "../../components/documentBookmarks";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string; code: string }
interface Document { id: string; title: string; document_code: string | null; original_file_name: string; file_size: number; file_type: string; category_id: string; department_id: string; status: string; access_level: string; updated_at: string }
interface Meta { page: number; limit: number; total: number; total_pages: number }
interface SearchMeta extends Meta { total_matches: number; total_documents: number; total_occurrences: number }

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResultDto[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [filters, setFilters] = useState<DocumentListFilterValues>(emptyDocumentListFilters);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [searchMeta, setSearchMeta] = useState<SearchMeta>({ page: 1, limit: 20, total: 0, total_matches: 0, total_documents: 0, total_occurrences: 0, total_pages: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<DocumentViewMode>("grid");
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const isSearching = filters.query.trim().length > 0;
  const bookmarks = useDocumentBookmarks(apiBase, token);

  const loadDocuments = useCallback(async () => {
    if (filters.personalView) return;
    setBusy(true); setError("");
    try {
      const endpoint = isSearching
        ? `${apiBase}/search?${buildDocumentSearchQuery(filters, page)}`
        : `${apiBase}/documents?${buildDocumentListQuery(filters, page)}`;
      const response = await fetch(endpoint, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      if (isSearching) {
        const body = await response.json() as SearchResponse;
        setSearchResults(body.data); setSearchMeta(body.meta); setDocuments([]);
      } else {
        const body = await response.json() as { data: Document[]; meta: Meta };
        setDocuments(body.data); setMeta(body.meta); setSearchResults([]);
      }
    } catch { setError(isSearching ? "Không thể tìm kiếm tài liệu." : "Không thể tải danh sách tài liệu."); }
    finally { setBusy(false); }
  }, [filters, isSearching, page, token]);

  useEffect(() => { void loadDocuments(); }, [loadDocuments]);
  useEffect(() => { setViewMode(readDocumentViewPreference(window.localStorage)); }, []);
  useEffect(() => {
    const personalView = readPersonalDocumentView(new URLSearchParams(window.location.search).get("view"));
    if (personalView) setFilters((current) => ({ ...current, personalView }));
  }, []);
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

  function changeView(mode: DocumentViewMode) {
    setViewMode(mode);
    storeDocumentViewPreference(mode, window.localStorage);
  }

  return (
    <UserLayout title={filters.personalView === "recent" ? "Tài liệu gần đây" : filters.personalView === "bookmarks" ? "Tài liệu đã đánh dấu" : isSearching ? "Kết quả tìm kiếm" : "Kho tài liệu"} count={filters.personalView ? undefined : isSearching ? searchMeta.total_documents : meta.total} activePath="/documents">
      <div className="document-list-page">
        <div className="submission-actions"><a className="primary-btn" href="/documents/submissions">Tải tài liệu / Tài liệu đã gửi</a></div>
        <DocumentFiltersPanel values={filters} departments={departments} categories={categories} searchContent busy={busy} onApply={(next) => { setPage(1); setFilters(next); }} onReset={() => { setPage(1); setFilters(emptyDocumentListFilters); }} />
        {error && <p className="error">{error}</p>}
        {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
        {filters.personalView ? <RecentlyOpenedDocuments view={filters.personalView} /> : <>
        {!busy && !error && (isSearching ? searchResults.length === 0 : documents.length === 0) && <p className="document-empty">Không có tài liệu phù hợp trong quyền truy cập của bạn.</p>}
        {!isSearching && <DocumentViewToggle value={viewMode} disabled={busy} onChange={changeView} />}
        {!isSearching && viewMode === "grid" && <div className="grid-view">
          {documents.map((item) => {
            const fileType = documentFileTypePresentation(item.file_type, item.original_file_name);
            return <div className="card" key={item.id}>
              <div className="card-actions"><DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} /><button className="icon-btn" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)} title="Tải xuống"><AnimatedIcon name="download" size={20} /></button></div>
              <div className={`card-icon ${fileType.iconClass}`} aria-label={`Loại tệp ${fileType.label}`}>{fileType.label}</div>
              <a href={`/documents/${item.id}`} className="card-title" title={item.title}>{item.title}</a>
              <div className="card-meta"><span>Mã: {item.document_code ?? "Không có"}</span><span>Quyền: <span className="badge active">{item.access_level}</span></span><span>{formatDocumentFileSize(item.file_size)}</span></div>
            </div>;
          })}
        </div>}
        {!isSearching && viewMode === "list" && documents.length > 0 && <div className="document-list-view">
          <table>
            <thead><tr><th>Tên tài liệu</th><th>Danh mục</th><th>Phòng ban</th><th>Loại</th><th>Kích thước</th><th>Cập nhật</th><th>Quyền</th><th><span className="visually-hidden">Thao tác</span></th></tr></thead>
            <tbody>{documents.map((item) => <tr key={item.id}>
              <td><a href={`/documents/${item.id}`}>{item.title}</a><small>{item.document_code ?? "Không có mã"}</small></td>
              <td>{documentMasterDataPresentation(item.category_id, categories)}</td>
              <td>{documentMasterDataPresentation(item.department_id, departments)}</td>
              <td><span className={`document-file-type ${item.file_type.toLowerCase()}`}>{item.file_type}</span></td>
              <td>{formatDocumentFileSize(item.file_size)}</td>
              <td>{formatDocumentDate(item.updated_at)}</td>
              <td><span className="badge active">{item.access_level}</span></td>
              <td><div className="document-list-actions"><DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} /><button className="icon-btn" disabled={busy || item.status !== "READY"} onClick={() => void download(item.id, item.original_file_name)} title="Tải xuống" aria-label={`Tải ${item.title}`}><AnimatedIcon name="download" size={20} /></button></div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {isSearching && searchResults.length > 0 && <section className="repository-search-results" aria-label="Kết quả tìm theo tên và nội dung">
          <p className="repository-search-summary">{searchMeta.total_matches} vị trí phù hợp trong {searchMeta.total_documents} tài liệu</p>
          {searchResults.map((item) => (
            <article key={`${item.match_type}:${item.chunk_id ?? item.document_id}`}>
              <div className="repository-search-result-heading">
                <a href={`/documents/${item.document_id}`}>{item.title}</a>
                <span>{item.match_type === "CHUNK" ? "Nội dung" : "Tên / mô tả"}</span>
              </div>
              <div className="repository-search-result-meta">
                {item.document_code && <span>Mã: {item.document_code}</span>}
                {item.section_title && <span>Mục: {item.section_number ? `${item.section_number} ` : ""}{item.section_title}</span>}
                {item.page_number && <span>Trang {item.page_number}</span>}
              </div>
              <p>{item.excerpt}</p>
            </article>
          ))}
        </section>}
        <nav className="user-pagination" aria-label="Phân trang tài liệu"><span>Trang {isSearching ? searchMeta.page : meta.page}/{Math.max(isSearching ? searchMeta.total_pages : meta.total_pages, 1)} · {isSearching ? `${searchMeta.total_matches} vị trí` : `${meta.total} tài liệu`}</span><div><button type="button" disabled={busy || page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</button><button type="button" disabled={busy || page >= (isSearching ? searchMeta.total_pages : meta.total_pages)} onClick={() => setPage((current) => current + 1)}>Sau</button></div></nav>
        </>}
      </div>
    </UserLayout>
  );
}
