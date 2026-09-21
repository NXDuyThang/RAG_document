"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import DocumentFiltersPanel from "../../../components/DocumentFiltersPanel";
import DocumentViewToggle from "../../../components/DocumentViewToggle";
import RecentlyOpenedDocuments from "../../../components/RecentlyOpenedDocuments";
import { buildDocumentListQuery, DocumentListFilterValues, emptyDocumentListFilters } from "../../../components/documentListFilters";
import { documentMasterDataPresentation } from "../../../components/documentMasterDataPresentation";
import { formatDocumentDate, formatDocumentFileSize, readDocumentViewPreference, storeDocumentViewPreference, type DocumentViewMode } from "../../../components/documentView";
import { documentFileTypePresentation } from "../../../components/documentPresentation";
import DocumentBookmarkButton from "../../../components/DocumentBookmarkButton";
import { useDocumentBookmarks } from "../../../components/documentBookmarks";
import { notifyDocumentsChanged } from "../../../components/documentEvents";
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string; code: string }
interface Document { id: string; title: string; status: string; document_code: string | null; original_file_name: string; file_type: string; file_size: number; category_id: string; department_id: string; updated_at: string }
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
    <div style={{ border: "1px solid #334155", padding: "8px", borderRadius: "6px", background: disabled ? "#0f172a" : "#0f172a", marginTop: "6px" }}>
      <input type="hidden" name={name} value={selectedIds.join(",")} />
      
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: selectedIds.length > 0 ? "8px" : "0" }}>
        {selectedIds.map(id => {
          const opt = options.find(o => o.id === id);
          return (
            <span key={id} style={{ background: "#1e293b", color: "#60a5fa", padding: "4px 8px", borderRadius: "12px", fontSize: "12px", display: "flex", alignItems: "center", border: "1px solid #3b82f6" }}>
              {opt ? opt.label : id}
              <button type="button" onClick={() => !disabled && toggle(id)} style={{ background: "none", border: "none", marginLeft: "4px", cursor: "pointer", color: "#93c5fd", padding: 0, fontWeight: "bold" }}>&times;</button>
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
            style={{ width: "100%", padding: "8px", boxSizing: "border-box", border: "1px solid #334155", borderRadius: "4px", background: "#1e293b", color: "white" }} 
          />
          {isOpen && (
            <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "#1e293b", border: "1px solid #334155", maxHeight: "200px", overflowY: "auto", zIndex: 10, boxShadow: "0 10px 15px -3px rgba(0,0,0,0.5)" }}>
              <div style={{ padding: "4px", textAlign: "right", borderBottom: "1px solid #334155" }}>
                <button type="button" onClick={() => setIsOpen(false)} style={{ fontSize: "12px", padding: "4px 8px", cursor: "pointer", background: "#334155", color: "white", border: "none", borderRadius: "4px" }}>Đóng</button>
              </div>
              {filteredOptions.length === 0 ? (
                <div style={{ padding: "8px", color: "#94a3b8", fontSize: "14px" }}>Không tìm thấy</div>
              ) : (
                filteredOptions.map(o => (
                  <label key={o.id} style={{ display: "flex", flexDirection: "row", alignItems: "center", padding: "8px", cursor: "pointer", borderBottom: "1px solid #334155", fontSize: "14px", margin: 0, color: "white" }}>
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
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [filters, setFilters] = useState<DocumentListFilterValues>(emptyDocumentListFilters);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [listBusy, setListBusy] = useState(false);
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

  function uploadWithProgress(path: string, form: FormData): Promise<any> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${apiBase}${path}`);
      xhr.setRequestHeader("authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText));
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.error?.message || `Lỗi tải lên (Status ${xhr.status})`));
          } catch {
            let errorMsg = `Upload failed (Status ${xhr.status})`;
            if (xhr.status === 413) errorMsg = "File vượt quá giới hạn dung lượng của máy chủ (Vercel giới hạn 4.5MB, Express giới hạn 25MB).";
            else if (xhr.status === 504) errorMsg = "Thời gian tải lên vượt quá giới hạn của máy chủ (Gateway Timeout).";
            else if (xhr.status === 404) errorMsg = "Không tìm thấy API. Hãy kiểm tra lại biến môi trường NEXT_PUBLIC_API_BASE_URL trên Vercel.";
            else if (xhr.status === 0) errorMsg = "Bị chặn bởi trình duyệt (CORS hoặc Mixed Content). Vui lòng cấu hình HTTPS cho API hoặc thêm URL vào WEB_ORIGIN.";
            reject(new Error(errorMsg));
          }
        }
      };
      xhr.onerror = () => reject(new Error("Lỗi mạng: Không thể kết nối tới API (có thể do CORS hoặc Mixed Content)."));
      xhr.send(form);
    });
  }

  async function upload(event: FormEvent<HTMLFormElement>) { 
    event.preventDefault(); 
    setError(""); 
    setUploadProgress(0);
    const formTarget = event.currentTarget; 
    const form = new FormData(formTarget); 
    
    const deptName = form.get("department_name") as string;
    if (deptName) {
      const d = departments.find(x => `${x.code} — ${x.name}` === deptName);
      if (d) { form.set("department_id", d.id); } else { form.set("department_id", deptName); }
      form.delete("department_name");
    }
    
    const catName = form.get("category_name") as string;
    if (catName) {
      const c = categories.find(x => `${x.code} — ${x.name}` === catName);
      if (c) { form.set("category_id", c.id); } else { form.set("category_id", catName); }
      form.delete("category_name");
    }

    try { 
      await uploadWithProgress("/documents", form); 
      formTarget.reset();
      setAccessLevel("PUBLIC");
      setIsUploadOpen(false); // Close modal on success
      notifyDocumentsChanged();
    } catch (e: any) { 
      console.warn("Upload error:", e); 
      setError(e.message || "Tải lên thất bại"); 
    } finally { 
      setUploadProgress(null);
      await loadDocuments();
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
    if (!confirm("Bạn có chắc muốn xóa tài liệu này? Mọi dữ liệu (file gốc, nội dung trích xuất) sẽ bị xóa.")) return; 
    try { 
      await request(`/documents/${id}`, { method: "DELETE" }); 
      await loadDocuments();
      notifyDocumentsChanged();
    } catch { 
      setError("Không thể xóa tài liệu."); 
    } 
  }

  const departmentOptions = departments.map(d => ({ id: d.id, label: `${d.code} — ${d.name}` }));
  const userOptions = users.map(u => ({ id: u.id, label: `${u.display_name} (@${u.username})` }));
  const changeView = (mode: DocumentViewMode) => { setViewMode(mode); storeDocumentViewPreference(mode, window.localStorage); };

  return (
    <AdminLayout
      title="Tài liệu"
      count={filters.personalView ? undefined : meta.total}
      activePath="/admin/documents"
      sidebarAction={
        <button className="primary-btn" onClick={() => setIsUploadOpen(true)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          Upload File
        </button>
      }
    >
      <div className="document-list-page">
        <DocumentFiltersPanel values={filters} departments={departments} categories={categories} showStatus busy={listBusy} onApply={(next) => { setPage(1); setFilters(next); }} onReset={() => { setPage(1); setFilters(emptyDocumentListFilters); }} />
        {error && !isUploadOpen && <p className="error">{error}</p>}
        {bookmarks.error && <p className="document-bookmark-error" aria-live="polite">{bookmarks.error}</p>}
        {filters.personalView ? <RecentlyOpenedDocuments admin view={filters.personalView} /> : <>
        {!listBusy && documents.length === 0 && !error && <p className="document-empty">Không có tài liệu phù hợp với bộ lọc.</p>}
        <DocumentViewToggle value={viewMode} disabled={listBusy} onChange={changeView} />
        {viewMode === "grid" && <div className="grid-view">
          {documents.map((item) => {
          const fileType = documentFileTypePresentation(item.file_type, item.original_file_name);
          
          return (
            <div className="card" key={item.id}>
              <div className="card-actions">
                <DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} />
                {item.status === "FAILED" && (
                  <button className="icon-btn" onClick={() => void retry(item.id)} title="Xử lý lại">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
                  </button>
                )}
                <button className="icon-btn" onClick={() => void remove(item.id)} title="Xóa">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
              </div>
              <div className={`card-icon ${fileType.iconClass}`} aria-label={`Loại tệp ${fileType.label}`}>{fileType.label}</div>
              <a href={`/admin/documents/${item.id}`} className="card-title" title={item.title}>{item.title}</a>
              <div className="card-meta">
                <span>{item.document_code || "Không có mã"}</span>
                <span>{item.status}</span>
              </div>
            </div>
          );
          })}
        </div>}
        {viewMode === "list" && documents.length > 0 && <div className="document-list-view">
          <table>
            <thead><tr><th>Tên tài liệu</th><th>Danh mục</th><th>Phòng ban</th><th>Loại</th><th>Kích thước</th><th>Cập nhật</th><th>Trạng thái</th><th><span className="visually-hidden">Thao tác</span></th></tr></thead>
            <tbody>{documents.map((item) => <tr key={item.id}>
              <td><a href={`/admin/documents/${item.id}`}>{item.title}</a><small>{item.document_code || "Không có mã"}</small></td>
              <td>{documentMasterDataPresentation(item.category_id, categories)}</td>
              <td>{documentMasterDataPresentation(item.department_id, departments)}</td>
              <td><span className={`document-file-type ${item.file_type.toLowerCase()}`}>{item.file_type}</span></td>
              <td>{formatDocumentFileSize(item.file_size)}</td>
              <td>{formatDocumentDate(item.updated_at)}</td>
              <td><span className={`badge ${item.status === "READY" ? "active" : item.status === "FAILED" ? "locked" : "inactive"}`}>{item.status}</span></td>
              <td><div className="document-list-actions">
                <DocumentBookmarkButton documentId={item.id} title={item.title} bookmarked={bookmarks.bookmarkedIds.has(item.id)} busy={bookmarks.busyId === item.id} onToggle={bookmarks.toggle} />
                {item.status === "FAILED" && <button className="icon-btn" onClick={() => void retry(item.id)} title="Xử lý lại" aria-label={`Xử lý lại ${item.title}`}>↻</button>}
                <button className="icon-btn" onClick={() => void remove(item.id)} title="Xóa" aria-label={`Xóa ${item.title}`}>×</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        <div className="document-pagination"><button className="secondary" disabled={listBusy || page <= 1} onClick={() => setPage((current) => current - 1)}>Trang trước</button><span>Trang {meta.page} / {Math.max(meta.total_pages, 1)} · {meta.total} tài liệu</span><button className="secondary" disabled={listBusy || page >= meta.total_pages} onClick={() => setPage((current) => current + 1)}>Trang sau</button></div>
        </>}
      </div>

      {isUploadOpen && (
        <div className="modal-overlay">
          <form className="modal" onSubmit={upload}>
            <h3>Upload File Mới</h3>
            {error && <p style={{ color: "#ef4444", marginBottom: "16px" }}>{error}</p>}
            
            <label>Tệp đính kèm
              <input name="file" type="file" accept="application/pdf,.docx,.doc,.xlsx" required disabled={uploadProgress !== null} />
            </label>
            
            <label>Tiêu đề tài liệu
              <input name="title" type="text" required maxLength={300} disabled={uploadProgress !== null} placeholder="Nhập tiêu đề..." />
            </label>
            
            <label>Mã tài liệu
              <input name="document_code" type="text" maxLength={100} disabled={uploadProgress !== null} placeholder="Nhập mã tài liệu..." />
            </label>
            
            <label>Phòng ban quản lý
              <input name="department_name" required list="department-suggestions" placeholder="Chọn phòng ban..." autoComplete="off" disabled={uploadProgress !== null} />
              <datalist id="department-suggestions">
                {departments.map((item) => <option key={item.id} value={`${item.code} — ${item.name}`} />)}
              </datalist>
            </label>
            
            <label>Danh mục tài liệu
              <input name="category_name" required list="category-suggestions" placeholder="Chọn danh mục..." autoComplete="off" disabled={uploadProgress !== null} />
              <datalist id="category-suggestions">
                {categories.map((item) => <option key={item.id} value={`${item.code} — ${item.name}`} />)}
              </datalist>
            </label>
            
            <label>Phạm vi truy cập
              <input name="access_level" list="access-suggestions" placeholder="Chọn phạm vi truy cập..." autoComplete="off" value={accessLevel} onChange={e => setAccessLevel(e.target.value)} disabled={uploadProgress !== null} />
              <datalist id="access-suggestions">
                <option value="PUBLIC">PUBLIC (Công khai)</option>
                <option value="DEPARTMENT">DEPARTMENT (Nội bộ phòng ban)</option>
                <option value="RESTRICTED">RESTRICTED (Hạn chế / Tùy chỉnh)</option>
              </datalist>
            </label>
            
            {accessLevel === "RESTRICTED" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
                <div>
                  <label style={{ margin: 0, marginBottom: "4px" }}>Allowlist phòng ban</label>
                  <MultiSelect name="allowed_department_ids" options={departmentOptions} disabled={uploadProgress !== null} />
                </div>
                <div>
                  <label style={{ margin: 0, marginBottom: "4px" }}>Allowlist người dùng</label>
                  <MultiSelect name="allowed_user_ids" options={userOptions} disabled={uploadProgress !== null} />
                </div>
              </div>
            )}
            
            {uploadProgress !== null ? (
              <div style={{ marginTop: "24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "0.85rem", color: "#cbd5e1" }}>
                  <span>Đang tải lên...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div style={{ width: "100%", height: "8px", background: "#334155", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${uploadProgress}%`, background: "#3b82f6", transition: "width 0.2s" }} />
                </div>
              </div>
            ) : (
              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setIsUploadOpen(false)}>Hủy bỏ</button>
                <button type="submit" className="btn-submit">Tải lên tài liệu</button>
              </div>
            )}
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
