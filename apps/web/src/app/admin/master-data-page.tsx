"use client";

import { confirmAction } from "../../components/confirmAction";
import AnimatedIcon from "../../components/AnimatedIcon";
import { ControlIcon } from "../../components/ControlIcon";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "../../components/WorkspaceFormDialog";
import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "./directory.module.css";

interface MasterRecord { id: string; name: string; code: string; status: "ACTIVE" | "INACTIVE"; parent_id?: string | null; description?: string | null }
interface Props { kind: "departments" | "categories"; title: string }
interface ApiErrorBody { error?: { message?: string } }
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

import Layout from "../../components/AdminLayout";

class ApiRequestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export default function MasterDataPage({ kind, title }: Props) {
  const [records, setRecords] = useState<MasterRecord[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const request = useCallback(async <T,>(path: string, options?: RequestInit): Promise<T> => {
    const token = sessionStorage.getItem("access_token");
    const response = await fetch(`${apiBase}${path}`, { ...options, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...options?.headers } });
    const body = await response.json().catch(() => null) as unknown;
    if (!response.ok) throw new ApiRequestError(response.status, (body as ApiErrorBody | null)?.error?.message ?? "Yêu cầu không thành công");
    return body as T;
  }, []);

  const load = useCallback(() => {
    setError("");
    setLoading(true);
    void Promise.all([request<{ data: { role: string } }>("/auth/me"), request<{ data: MasterRecord[] }>(`/${kind}`)]).then(([profile, list]) => { setIsAdmin(profile.data.role === "ADMIN"); setRecords(list.data); }).catch(() => setError("Không thể tải dữ liệu hoặc phiên đăng nhập đã hết hạn.")).finally(() => setLoading(false));
  }, [kind, request]);
  
  useEffect(load, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setCreating(true); setError("");
    const formEl = event.currentTarget;
    const data = Object.fromEntries(new FormData(formEl)) as Record<string, any>;
    
    if (!data.parent_id) delete data.parent_id; if (!data.description) delete data.description;
    try {
      await request(`/${kind}`, { method: "POST", body: JSON.stringify(data) }); 
      formEl.reset(); 
      setIsCreateOpen(false);
      load(); 
    } catch {
      setError("Không thể tạo. Hãy kiểm tra dữ liệu, mã trùng hoặc quyền truy cập."); 
    } finally { setCreating(false); }
  }

  async function toggle(record: MasterRecord) {
    if (record.status === "ACTIVE" && !await confirmAction("Khóa " + record.name + "? Mục này sẽ ngừng hoạt động và không thể chọn cho tài liệu mới.")) return;
    const status = record.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setError("");
    setUpdatingId(record.id);
    try {
      const body = await request<{ data: MasterRecord }>(`/${kind}/${record.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setRecords(current => current.map(item => item.id === record.id ? body.data : item));
    } catch (requestError) {
      setError(requestError instanceof ApiRequestError
        ? requestError.message
        : `Không thể ${status === "INACTIVE" ? "khóa" : "mở khóa"} ${title.toLowerCase()}.`);
    } finally {
      setUpdatingId(null);
    }
  }

  const isDepartment = kind === "departments";
  const showDescription = !isDepartment && records.some(record => Boolean(record.description?.trim()));
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const filtered = records.filter(record => (!statusFilter || record.status === statusFilter) &&
    (record.name + " " + record.code).toLowerCase().includes(search.trim().toLowerCase()));
  const activeCount = records.filter((record) => record.status === "ACTIVE").length;
  const createAction = isAdmin && (
    <button className="primary-btn" type="button" onClick={() => { setError(""); setValid(false); setIsCreateOpen(true); }}>
      {isDepartment ? <ControlIcon name="plus" /> : <AnimatedIcon name="add" size={20} />}
      {isDepartment ? "Tạo phòng ban" : "Tạo mới"}
    </button>
  );

  return (
    <Layout
      title={title}
      count={loading ? undefined : filtered.length}
      activePath={`/admin/${kind}`}
      pageActions={createAction}
    >
      {error && <p className="error" role="alert">{error}</p>}
      {isDepartment && !loading && (!error || records.length > 0) && (
        <dl className={styles.summary + " directory-totals"}>
          <div><dt><span className={styles.mark}><ControlIcon name="check" /></span>Đang hoạt động</dt><dd>{loading ? "…" : activeCount}</dd></div>
          <div><dt><span className={styles.mark}><ControlIcon name="lock" /></span>Ngừng hoạt động</dt><dd>{loading ? "…" : records.length - activeCount}</dd></div>
        </dl>
      )}
      {isDepartment && <div className="share-register-filters department-search">
        <input type="search" placeholder="Tìm tên hoặc mã phòng ban" aria-label="Tìm phòng ban" value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="Trạng thái phòng ban" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
          <option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Ngừng hoạt động</option>
        </select>
      </div>}
      <div className={isDepartment ? styles.panel : "table-view category-list"} aria-busy={isDepartment ? loading : undefined}>
        <table className={isDepartment ? `${styles.table} ${styles.departments}` : "data-table"} data-descriptions={showDescription}>
          <thead>
            <tr>
              {!isDepartment && <th>Mã</th>}
              <th>Tên {title.toLowerCase()}</th>
              {showDescription && <th>Mô tả</th>}
              <th>Trạng thái</th>
              {isAdmin && <th className={isDepartment ? styles.actionCell : undefined} style={isDepartment ? undefined : { width: "120px", textAlign: "center" }}>{isDepartment ? <span className="sr-only">Hành động</span> : "Hành động"}</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((record) => (
              <tr key={record.id}>
                {isDepartment ? (
                  <td><div className={styles.identity}><span className={styles.mark}><ControlIcon name="building" /></span><div><strong>{record.name}</strong><small>{record.code} · {records.find(parent => parent.id === record.parent_id)?.name ?? "Cấp gốc"}</small></div></div></td>
                ) : (
                  <><td style={{ fontWeight: 500, color: "var(--ws-text, white)" }}>{record.code}</td><td style={{ color: "var(--ws-text, #cbd5e1)" }}>{record.name}</td></>
                )}
                {showDescription && <td style={{ color: "var(--ws-muted, #94a3b8)", fontSize: "0.9rem" }}>{record.description?.trim() || "—"}</td>}
                <td>
                  {isDepartment ? (
                    <span className={`${styles.status} ${record.status === "ACTIVE" ? styles.active : ""}`}>{record.status === "ACTIVE" ? "Hoạt động" : "Ngừng hoạt động"}</span>
                  ) : <span className={`badge ${record.status.toLowerCase()}`}>{record.status === "ACTIVE" ? "HOẠT ĐỘNG" : "NGỪNG DÙNG"}</span>}
                </td>
                {isAdmin && (
                  <td style={isDepartment ? undefined : { textAlign: "center" }}>
                    <button type="button" className={isDepartment ? styles.iconButton : "icon-btn"} disabled={updatingId === record.id} aria-busy={updatingId === record.id} onClick={() => void toggle(record)} title={record.status === "ACTIVE" ? "Khóa" : "Mở khóa"} aria-label={`${record.status === "ACTIVE" ? "Khóa" : "Mở khóa"} ${record.name}`}>
                      {isDepartment ? <ControlIcon name={record.status === "ACTIVE" ? "lock" : "unlock"} /> : <AnimatedIcon name={record.status === "ACTIVE" ? "lock" : "unlock"} size={20} />}
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={(isDepartment ? 2 : 3) + Number(showDescription) + Number(isAdmin)} className={isDepartment ? styles.empty : undefined} style={isDepartment ? undefined : { textAlign: "center", padding: "32px", color: "var(--ws-muted, #94a3b8)" }}>
                  {isDepartment ? <div role="status"><ControlIcon name="building" />{loading ? "Đang tải phòng ban…" : error ? "Không thể hiển thị danh sách phòng ban." : "Chưa có phòng ban."}</div> : "Chưa có dữ liệu nào."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isCreateOpen && isAdmin && (
        <WorkspaceFormDialog titleId="master-data-create-title" busy={creating} onClose={() => setIsCreateOpen(false)}>
          <form className="modal" onSubmit={create} onChange={event => setValid(event.currentTarget.matches(":valid"))}>
            <WorkspaceDialogHeader titleId="master-data-create-title" busy={creating} onClose={() => setIsCreateOpen(false)}>Tạo {title.toLowerCase()} mới</WorkspaceDialogHeader>
            {error && <p className="error" role="alert">{error}</p>}
            
            <label>Tên *
              <input data-dialog-autofocus="" type="text" name="name" required maxLength={200} disabled={creating} placeholder={`Nhập tên ${title.toLowerCase()}...`} />
            </label>
            
            <label>Mã *
              <input type="text" name="code" required minLength={2} maxLength={kind === "departments" ? 30 : 50} pattern="[A-Za-z0-9_\-]+" disabled={creating} placeholder={`Nhập mã ${title.toLowerCase()} (viết liền không dấu)...`} />
            </label>
            
            {kind === "departments" ? (
              <label>Phòng ban cha
                <select name="parent_id" defaultValue="">
                  <option value="">Không có (Phòng ban gốc)</option>
                  {records.map(record => <option key={record.id} value={record.id}>{record.name}</option>)}
                </select>
              </label>
            ) : (
              <label>Mô tả
                <textarea name="description" maxLength={1000} placeholder="Nhập mô tả (không bắt buộc)..." rows={4} />
              </label>
            )}
            
            <div className="modal-actions workspace-dialog-actions">
              <button type="button" className="btn-cancel" disabled={creating} onClick={() => setIsCreateOpen(false)}>Hủy bỏ</button>
              <button type="submit" className="btn-submit" data-dialog-action="primary" disabled={creating || !valid}>{creating ? "Đang tạo…" : "Tạo mới"}</button>
            </div>
          </form>
        </WorkspaceFormDialog>
      )}
    </Layout>
  );
}
