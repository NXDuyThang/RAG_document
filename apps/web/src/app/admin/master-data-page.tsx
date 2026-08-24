"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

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
  const [isCreateOpen, setIsCreateOpen] = useState(false);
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
    void Promise.all([request<{ data: { role: string } }>("/auth/me"), request<{ data: MasterRecord[] }>(`/${kind}`)]).then(([profile, list]) => { setIsAdmin(profile.data.role === "ADMIN"); setRecords(list.data); }).catch(() => setError("Không thể tải dữ liệu hoặc phiên đăng nhập đã hết hạn."));
  }, [kind, request]);
  
  useEffect(load, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); 
    const formEl = event.currentTarget;
    const data = Object.fromEntries(new FormData(formEl)) as Record<string, any>;
    
    if (data.parent_name) {
      const p = records.find(r => r.name === data.parent_name);
      if (p) { data.parent_id = p.id; } else { data.parent_id = data.parent_name; }
      delete data.parent_name;
    }
    
    if (!data.parent_id) delete data.parent_id; if (!data.description) delete data.description;
    try { 
      await request(`/${kind}`, { method: "POST", body: JSON.stringify(data) }); 
      formEl.reset(); 
      setIsCreateOpen(false);
      load(); 
    } catch { 
      setError("Không thể tạo. Hãy kiểm tra dữ liệu, mã trùng hoặc quyền truy cập."); 
    }
  }

  async function toggle(record: MasterRecord) {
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

  const iconClass = kind === "departments" ? "dept" : "cat";
  const iconText = kind === "departments" ? "DPT" : "CAT";

  return (
    <Layout
      title={title}
      count={records.length}
      activePath={`/admin/${kind}`}
      sidebarAction={
        isAdmin ? (
          <button className="primary-btn" onClick={() => setIsCreateOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Tạo mới
          </button>
        ) : undefined
      }
    >
      {error && <p className="error" role="alert">{error}</p>}
      <div className="table-view">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên {title.toLowerCase()}</th>
              {kind === "categories" && <th>Mô tả</th>}
              <th>Trạng thái</th>
              {isAdmin && <th style={{ width: "80px", textAlign: "center" }}>Hành động</th>}
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td style={{ fontWeight: 500, color: "white" }}>{record.code}</td>
                <td style={{ color: "#cbd5e1" }}>{record.name}</td>
                {kind === "categories" && <td style={{ color: "#94a3b8", fontSize: "0.9rem" }}>{record.description || "-"}</td>}
                <td>
                  <span className={`badge ${record.status.toLowerCase()}`}>{record.status === "ACTIVE" ? "HOẠT ĐỘNG" : "NGỪNG DÙNG"}</span>
                </td>
                {isAdmin && (
                  <td style={{ textAlign: "center" }}>
                    <button type="button" className="icon-btn" disabled={updatingId === record.id} aria-busy={updatingId === record.id} onClick={() => void toggle(record)} title={record.status === "ACTIVE" ? "Khóa" : "Mở khóa"}>
                      {record.status === "ACTIVE" ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>
                      )}
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {records.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? (kind === "categories" ? 5 : 4) : (kind === "categories" ? 4 : 3)} style={{ textAlign: "center", padding: "32px", color: "#94a3b8" }}>
                  Chưa có dữ liệu nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isCreateOpen && isAdmin && (
        <div className="modal-overlay">
          <form className="modal" onSubmit={create}>
            <h3>Tạo {title.toLowerCase()} mới</h3>
            {error && <p style={{ color: "#ef4444", marginBottom: "16px" }}>{error}</p>}
            
            <label>Tên
              <input name="name" required maxLength={200} placeholder={`Nhập tên ${title.toLowerCase()}...`} />
            </label>
            
            <label>Mã
              <input name="code" required minLength={2} maxLength={kind === "departments" ? 30 : 50} pattern="[A-Za-z0-9_-]+" placeholder={`Nhập mã ${title.toLowerCase()} (viết liền không dấu)...`} />
            </label>
            
            {kind === "departments" ? (
              <label>Phòng ban cha
                <input name="parent_name" list="parent-suggestions" placeholder="-- Không có (Phòng ban gốc) --" autoComplete="off" />
                <datalist id="parent-suggestions">
                  {records.map(r => <option key={r.id} value={r.name} />)}
                </datalist>
              </label>
            ) : (
              <label>Mô tả
                <textarea name="description" maxLength={1000} placeholder="Nhập mô tả (không bắt buộc)..." rows={4} />
              </label>
            )}
            
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setIsCreateOpen(false)}>Hủy bỏ</button>
              <button type="submit" className="btn-submit">Tạo mới</button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
}
