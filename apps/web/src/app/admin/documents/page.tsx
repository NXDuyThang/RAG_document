"use client";
import AccessBadge from "../../../components/AccessBadge";
import { confirmAction } from "../../../components/confirmAction";
import { Trash } from "../../../components/DocumentWorkflows";
import DocumentCodePreview from "../../../components/DocumentCodePreview";
import UploadFileField from "../../../components/UploadFileField";
import { ValidityBadge, ValidityFields } from "../../../components/DocumentValidity";

import AnimatedIcon from "../../../components/AnimatedIcon";
import DocumentReloadButton from "../../../components/DocumentReloadButton";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "../../../components/WorkspaceFormDialog";
import { INITIAL_DOCUMENT_VERSION } from "@document-rag/contracts";
import DocumentProcessingStatus from "../../../components/DocumentProcessingStatus";
import type { DocumentDto, ProcessingProgressDto } from "@document-rag/contracts";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import DocumentFiltersPanel from "../../../components/DocumentFiltersPanel";
import DocumentSearchEmpty from "../../../components/DocumentSearchEmpty";
import DocumentViewToggle from "../../../components/DocumentViewToggle";
import RecentlyOpenedDocuments from "../../../components/RecentlyOpenedDocuments";
import { buildDocumentListQuery, clearDocumentFilterFacets, countDocumentFilterFacets, DocumentListFilterValues, emptyDocumentListFilters } from "../../../components/documentListFilters";
import { documentMasterDataPresentation } from "../../../components/documentMasterDataPresentation";
import { formatDocumentDate, formatDocumentFileSize, readDocumentViewPreference, storeDocumentViewPreference, type DocumentViewMode } from "../../../components/documentView";
import { documentFileTypePresentation } from "../../../components/documentPresentation";
import DocumentBookmarkButton from "../../../components/DocumentBookmarkButton";
import DocumentShareDialog from "../../../components/DocumentShareDialog";
import { useDocumentBookmarks } from "../../../components/documentBookmarks";
import { notifyDocumentsChanged } from "../../../components/documentEvents";
import { financeUploadDepartmentId, requestDocumentUpload } from "../../../components/documentUpload";
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string; code: string }
interface Document { validity?: import("@document-rag/contracts").DocumentValidity | null; id: string; title: string; status: string; processing_progress?: ProcessingProgressDto | null; document_code: string | null; original_file_name: string; file_type: string; file_size: number; category_id: string; department_id: string; updated_at: string; access_level: DocumentDto["access_level"] }
interface Meta { page: number; limit: number; total: number; total_pages: number }

function MultiSelect({ name, options, disabled }: { name: string, options: {id: string, label: string}[], disabled: boolean }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  
  const filteredOptions = options.filter(o => o.label.toLowerCase().includes(search.toLowerCase()));

  function toggle(id: string) {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(x => x !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  }

  return (
    <div style={{ border: "1px solid var(--ws-line, #334155)", padding: "8px", borderRadius: "6px", background: "var(--ws-canvas, #0f172a)", marginTop: "6px" }}>
      <input type="hidden" name={name} value={selectedIds.join(",")} />
      
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: selectedIds.length > 0 ? "8px" : "0" }}>
        {selectedIds.map(id => {
          const opt = options.find(o => o.id === id);
          return (
            <span key={id} style={{ background: "var(--ws-surface, #1e293b)", color: "var(--theme-link, #60a5fa)", padding: "4px 8px", borderRadius: "12px", fontSize: "12px", display: "flex", alignItems: "center", border: "1px solid #3b82f6" }}>
              {opt ? opt.label : id}
              <button type="button" onClick={() => !disabled && toggle(id)} style={{ background: "none", border: "none", marginLeft: "4px", cursor: "pointer", color: "var(--theme-link, #93c5fd)", padding: 0, fontWeight: "bold" }}>&times;</button>
            </span>
          );
        })}
      </div>
      
      {!disabled && (
        <div style={{ position: "relative" }}>
          <input 
            type="text" 
            placeholder="Tìm kiếm..." 
            value={search} 
            onChange={e => setSearch(e.target.value)} 
            onFocus={() => setIsOpen(true)}
            style={{ width: "100%", padding: "8px", boxSizing: "border-box", border: "1px solid var(--ws-line, #334155)", borderRadius: "4px", background: "var(--ws-surface, #1e293b)", color: "var(--ws-text, white)" }}
          />
          {isOpen && (
            <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "var(--ws-surface, #1e293b)", border: "1px solid var(--ws-line, #334155)", maxHeight: "200px", overflowY: "auto", zIndex: 10, boxShadow: "0 10px 15px -3px rgba(0,0,0,0.5)" }}>
              <div style={{ padding: "4px", textAlign: "right", borderBottom: "1px solid var(--ws-line, #334155)" }}>
                <button type="button" onClick={() => setIsOpen(false)} style={{ fontSize: "12px", padding: "4px 8px", cursor: "pointer", background: "var(--ws-raised, #334155)", color: "var(--ws-text, white)", border: "none", borderRadius: "4px" }}>Đóng</button>
              </div>
              {filteredOptions.length === 0 ? (
                <div style={{ padding: "8px", color: "var(--ws-muted, #94a3b8)", fontSize: "14px" }}>Không tìm thấy</div>
              ) : (
                filteredOptions.map(o => (
                  <label key={o.id} style={{ display: "flex", flexDirection: "row", alignItems: "center", padding: "8px", cursor: "pointer", borderBottom: "1px solid var(--ws-line, #334155)", fontSize: "14px", margin: 0, color: "var(--ws-text, white)" }}>
                    <input type="checkbox" checked={selectedIds.includes(o.id)} onChange={() => toggle(o.id)} style={{ marginRight: "8px", width: "auto", margin: 0, padding: 0 }} />
                    <span style={{ marginLeft: "8px" }}>{o.label}</span>
                  </label>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import AdminLayout from "../../../components/AdminLayout";

export default function AdminDocumentsPage() {
  const [departments, setDepartments] = useState<Option[]>([]); 
  const [categories, setCategories] = useState<Option[]>([]); 
  const [documents, setDocuments] = useState<Document[]>([]); 
  const [viewMode, setViewMode] = useState<DocumentViewMode>("grid");
  const [users, setUsers] = useState<{id: string, display_name: string, username: string}[]>([]);
  const [error, setError] = useState(""); 
  const [uploadError, setUploadError] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadDepartmentId, setUploadDepartmentId] = useState<string | null>(null);
  const [filters, setFilters] = useState<DocumentListFilterValues>(emptyDocumentListFilters);
  const searchInput = useRef<HTMLInputElement>(null);
  const applyDocumentFilters = (values: DocumentListFilterValues) => { setPage(1); setFilters(values); };
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [uploadValid, setUploadValid] = useState(false);
  const [listBusy, setListBusy] = useState(true);
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const bookmarks = useDocumentBookmarks(apiBase, token);

  const [accessLevel, setAccessLevel] = useState("PUBLIC");

  const request = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`${apiBase}${path}`, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}` } }); 
    if (!response.ok) {
      const err = await response.json().catch(() => ({})); 
      throw new Error(err.error?.message || "Request failed"); 
    } 
    if (response.status === 204) return; 
    return response.json(); 
  }, [token]);

  const loadReferenceData = useCallback(async () => {
    try {
      const [d, c, u] = await Promise.all([
        request("/departments?status=ACTIVE"), 
        request("/categories?status=ACTIVE"), 
        request("/users")
      ]); 
      setDepartments(d.data); 
      setCategories(c.data); 
      setUsers(u.data);
    } catch {
      setError("Không thể tải dữ liệu."); 
    } 
  }, [request]);

  const documentListPath = `/documents?${buildDocumentListQuery(filters, page)}`;
  const loadDocuments = useCallback(async () => {
    if (filters.personalView) return;
    setListBusy(true); setError("");
    try {
      const response = await request(documentListPath);
      setDocuments(response.data); setMeta(response.meta);
    } catch { setError("Không thể tải danh sách tài liệu."); }
    finally { setListBusy(false); }
  }, [documentListPath, filters.personalView, request]);

  // Initial load
  useEffect(() => { void loadReferenceData(); }, [loadReferenceData]);
  useEffect(() => { void loadDocuments(); }, [loadDocuments]);
  useEffect(() => { setViewMode(readDocumentViewPreference(window.localStorage)); }, []);

  // Auto reload for processing documents
  useEffect(() => {
    if (filters.personalView) return;
    const hasProcessing = documents.some(d => d.status === "PENDING" || d.status === "PROCESSING");
    if (!hasProcessing) return;
    const interval = setInterval(() => {
      request(documentListPath).then(res => { setDocuments(res.data); setMeta(res.meta); }).catch(() => {});
    }, 3000);
    return () => clearInterval(interval);
  }, [documentListPath, documents, filters.personalView, request]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); 
    setUploadError("");
    setUploadProgress(0);
    const formTarget = event.currentTarget; 
    const form = new FormData(formTarget);
    for (const field of ["valid_from", "valid_until"]) if (!form.get(field)) form.delete(field);
    
    try {
      await requestDocumentUpload(`${apiBase}/documents`, token, form, setUploadProgress);
      formTarget.reset();
      setAccessLevel("PUBLIC");
      setIsUploadOpen(false); // Close modal on success
      notifyDocumentsChanged();
      await loadDocuments();
    } catch (e: any) {
      setUploadError(e.message || "Tải lên thất bại");
    } finally {
      setUploadProgress(null);
    } 
  }

  async function retry(id: string) {
    try {
      await request(`/documents/${id}/process/retry`, { method: "POST" }); 
      await loadDocuments();
      notifyDocumentsChanged();
    } catch {
      setError("Không thể yêu cầu xử lý lại tài liệu."); 
    } 
  }

  async function remove(id: string) {
    if (!await confirmAction("Chuyển tài liệu vào thùng rác? Liên kết công khai sẽ bị thu hồi. Bạn có thể khôi phục tài liệu sau.")) return;
    try {
      await request(`/documents/${id}/trash`, { method: "POST" });
      await loadDocuments();
      notifyDocumentsChanged();
    } catch {
      setError("Không thể chuyển vào thùng rác. Chỉ áp dụng cho tài liệu đã xử lý xong hoặc thất bại.");
    } 
  }

  const departmentOptions = departments.map(d => ({ id: d.id, label: `${d.code} — ${d.name}` }));
  const userOptions = users.map(u => ({ id: u.id, label: `${u.display_name} (@${u.username})` }));
  const changeView = (mode: DocumentViewMode) => { setViewMode(mode); storeDocumentViewPreference(mode, window.localStorage); };

  return (
    <AdminLayout
      title="Kho tài liệu"
      activePath="/admin/documents"
      hideTitle
    >
      <div className="document-list-page admin-workspace-page admin-library">
        <header className="admin-page-intro">
          <div className="admin-page-title">
            <span className="admin-page-icon"><AnimatedIcon name="folder" size={25} /></span>
            <div><h1>Kho tài liệu <span className="workspace-count">{listBusy ? "—" : meta.total}</span></h1><p>Tìm, phân loại và quản lý tài liệu nội bộ.</p></div>
          </div>
          {!filters.personalView && <DocumentViewToggle value={viewMode} disabled={listBusy} onChange={changeView} />}
          <Trash onChange={() => { void loadDocuments(); notifyDocumentsChanged(); }} />
          <button type="button" className="admin-page-button is-primary" aria-haspopup="dialog" onClick={() => { setUploadError(""); setUploadDepartmentId(null); setUploadValid(false); setIsUploadOpen(true); }}>
            <AnimatedIcon name="upload" size={19} />Tải tài liệu lên
          </button>
        </header>
        <DocumentFiltersPanel values={filters} departments={departments} categories={categories} showStatus busy={listBusy} searchInput={searchInput}
          total={listBusy || error || filters.personalView ? undefined : meta.total}
          onApply={applyDocumentFilters} onReset={() => applyDocumentFilters(emptyDocumentListFilters)} />

        {error && !isUploadOpen && <p className="error">{error}</p>}
        {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
        {filters.personalView ? <RecentlyOpenedDocuments admin view={filters.personalView} /> : <>
        {listBusy && documents.length === 0 && <p className="admin-page-empty" role="status">Đang tải tài liệu…</p>}
        {!listBusy && documents.length === 0 && !error && <DocumentSearchEmpty searchInput={searchInput} hasQuery={Boolean(filters.query.trim())}
          onClearFilters={countDocumentFilterFacets(filters) > 0 ? () => applyDocumentFilters(clearDocumentFilterFacets(filters)) : undefined} />}
        {viewMode === "grid" && <div className="grid-view">
          {documents.map((item) => {
          const fileType = documentFileTypePresentation(item.file_type, item.original_file_name);
          
          return (
            <div className="card" key={item.id}>
              <div className="document-card-header">
                <div className={`card-icon ${fileType.iconClass}`} aria-label={`Loại tệp ${fileType.label}`}>{fileType.label}</div>
                <div className="document-list-actions">
                  {item.status === "READY" && <DocumentShareDialog apiBase={apiBase} documentId={item.id} token={token} canCreatePublic accessLevel={item.access_level} listTitle={item.title} />}
                  <DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} />
                  <button type="button" className="document-file-action document-file-action-danger" onClick={() => void remove(item.id)} title="Chuyển vào thùng rác" aria-label={`Chuyển ${item.title} vào thùng rác`} disabled={!(["READY", "FAILED"].includes(item.status))}>
                    <AnimatedIcon name="trash" size={20} />
                  </button>
                </div>
              </div>
              <a href={`/admin/documents/${item.id}`} className="card-title" title={item.title}>{item.title}</a>
              <ValidityBadge period={item.validity} compact />
              <div className="card-meta">
                <span>{item.document_code || "Không có mã"}</span><span>{formatDocumentFileSize(item.file_size)}</span>
                <AccessBadge level={item.access_level}/>
                <DocumentProcessingStatus status={item.status} progress={item.processing_progress} />
                {item.status === "FAILED" && <DocumentReloadButton onReload={() => retry(item.id)} label="Xử lý lại" busyLabel="Đang gửi…" ariaLabel={`Xử lý lại ${item.title}`} />}
              </div>
            </div>
          );
          })}
        </div>}
        {viewMode === "list" && documents.length > 0 && <div className="document-list-view" role="region" aria-label="Danh sách tài liệu" tabIndex={0}>
          <table>
            <thead><tr><th>Tên tài liệu</th><th>Danh mục</th><th>Phòng ban</th><th>Loại</th><th>Kích thước</th><th>Cập nhật</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>{documents.map((item) => <tr key={item.id}>
              <td><a href={`/admin/documents/${item.id}`}>{item.title}</a><small>{item.document_code || "Không có mã"}</small><ValidityBadge period={item.validity} /></td>
              <td>{documentMasterDataPresentation(item.category_id, categories)}</td>
              <td>{documentMasterDataPresentation(item.department_id, departments)}</td>
              <td><span className={`document-file-type ${item.file_type.toLowerCase()}`}>{item.file_type}</span></td>
              <td>{formatDocumentFileSize(item.file_size)}</td>
              <td>{formatDocumentDate(item.updated_at)}</td>
              <td><DocumentProcessingStatus status={item.status} progress={item.processing_progress} /></td>
              <td><div className="document-list-actions">
                {item.status === "READY" && <DocumentShareDialog apiBase={apiBase} documentId={item.id} token={token} canCreatePublic accessLevel={item.access_level} listTitle={item.title} />}
                <DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} />
                {item.status === "FAILED" && <DocumentReloadButton onReload={() => retry(item.id)} label="Xử lý lại" busyLabel="Đang gửi…" ariaLabel={`Xử lý lại ${item.title}`} />}
                <button type="button" className="document-file-action document-file-action-danger" onClick={() => void remove(item.id)} title="Chuyển vào thùng rác" aria-label={`Chuyển ${item.title} vào thùng rác`} disabled={!(["READY", "FAILED"].includes(item.status))}><AnimatedIcon name="trash" size={20} /></button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        <nav className="user-pagination" aria-label="Phân trang tài liệu"><span>{listBusy ? "—" : `${meta.total} tài liệu · Trang ${meta.page}/${Math.max(meta.total_pages, 1)}`}</span><div><button type="button" disabled={listBusy || page <= 1} onClick={() => setPage((current) => current - 1)}><AnimatedIcon name="arrow" direction="left" size={16} />Trước</button><button type="button" disabled={listBusy || page >= meta.total_pages} onClick={() => setPage((current) => current + 1)}>Sau<AnimatedIcon name="arrow" size={16} /></button></div></nav>
        </>}
      </div>

      {isUploadOpen && (
        <WorkspaceFormDialog titleId="admin-upload-title" busy={uploadProgress !== null} onClose={() => setIsUploadOpen(false)}>
          <form className="modal upload-grid" onChange={event => { const form = event.currentTarget; queueMicrotask(() => setUploadValid(form.matches(":valid"))); }} onSubmit={upload}>
            <WorkspaceDialogHeader titleId="admin-upload-title" busy={uploadProgress !== null} onClose={() => setIsUploadOpen(false)}>
              Tải tài liệu mới <span className="submission-version">{INITIAL_DOCUMENT_VERSION}</span>
            </WorkspaceDialogHeader>
            <div className="upload-body">
            <label>Tệp đính kèm *
              <UploadFileField required disabled={uploadProgress !== null} />
            </label>


            <details><summary>Thời hạn hiệu lực (tùy chọn)</summary><ValidityFields /></details>
            {uploadError && <p className="error" role="alert">{uploadError}</p>}
            {error && <p className="error" role="alert">{error}</p>}
            

            
            <label>Tên tài liệu *
              <input name="title" type="text" required pattern=".*\S.*" maxLength={300} disabled={uploadProgress !== null} placeholder="Nhập tên tài liệu..." />
            </label>
            
            <DocumentCodePreview departmentCode={departments.find(item => item.id === (uploadDepartmentId ?? financeUploadDepartmentId(departments)))?.code} />
            
            <label>Phòng ban phụ trách *
              <select name="department_id" required value={uploadDepartmentId ?? financeUploadDepartmentId(departments)} onChange={event => setUploadDepartmentId(event.target.value)} disabled={uploadProgress !== null}>
                <option value="" disabled>Chọn phòng ban...</option>
                {departments.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
              </select>
            </label>
            
            <label>Danh mục tài liệu *
              <select name="category_id" required defaultValue="" disabled={uploadProgress !== null}>
                <option value="" disabled>Chọn danh mục...</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
              </select>
            </label>
            
            <label>Phạm vi truy cập
              <select name="access_level" value={accessLevel} onChange={e => setAccessLevel(e.target.value)} disabled={uploadProgress !== null}>
                <option value="PUBLIC">Công khai trong hệ thống</option>
                <option value="DEPARTMENT">Nội bộ phòng ban</option>
                <option value="RESTRICTED">Hạn chế theo danh sách</option>
              </select>
            </label>
            
            {accessLevel === "RESTRICTED" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ margin: 0, marginBottom: "4px" }}>Cho phép phòng ban</label>
                  <MultiSelect name="allowed_department_ids" options={departmentOptions} disabled={uploadProgress !== null} />
                </div>
                <div>
                  <label style={{ margin: 0, marginBottom: "4px" }}>Cho phép người dùng</label>
                  <MultiSelect name="allowed_user_ids" options={userOptions} disabled={uploadProgress !== null} />
                </div>
              </div>
            )}
            
            </div>
            {uploadProgress !== null ? (
              <div style={{ marginTop: "24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "0.85rem", color: "var(--ws-text, #cbd5e1)" }}>
                  <span>{uploadProgress === 100 ? "Đang lưu tệp trên máy chủ…" : "Đang tải lên…"}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <progress className="document-upload-progress" max={100} value={uploadProgress} aria-label="Tiến độ tải tệp lên" />
                <p className="document-processing-note">Sau khi máy chủ nhận tệp, phân tích sẽ chạy nền. Bạn có thể rời trang hoặc đăng nhập lại để xem tiến độ.</p>
              </div>
            ) : (
              <div className="modal-actions workspace-dialog-actions">
                <button type="button" className="btn-cancel" onClick={() => setIsUploadOpen(false)}>Hủy</button>
                <button type="submit" className="btn-submit" data-dialog-action="primary" disabled={!uploadValid}>Tải lên tài liệu</button>
              </div>
            )}
          </form>
        </WorkspaceFormDialog>
      )}
    </AdminLayout>
  );
}
