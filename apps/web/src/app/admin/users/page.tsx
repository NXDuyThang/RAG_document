"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

interface User { id: string; username: string; display_name: string; role: "ADMIN" | "USER"; status: "ACTIVE" | "LOCKED"; auth_source: "LOCAL" | "NKS"; department_id: string | null }
interface Option { id: string; name: string; code: string }
interface ApiErrorBody { error?: { code?: string; message?: string; details?: Array<{ path?: unknown; message?: unknown }> } }

class ApiRequestError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly details: Array<{ path?: unknown; message?: unknown }> = []) {
    super(message);
  }
}

function createUserErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return "Không thể tạo tài khoản. Vui lòng thử lại.";
  if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.status === 403) return "Tài khoản hiện tại không có quyền tạo tài khoản mới.";
  if (error.status === 409) return error.message || "Tên đăng nhập hoặc email đã tồn tại.";
  if (error.status === 400) {
    if (error.message !== "Request validation failed") return error.message;
    const paths = new Set(error.details.map((detail) => String(detail.path ?? "")));
    if (paths.has("username")) return "Tên đăng nhập chỉ gồm 3–64 ký tự: chữ cái, số, dấu chấm, gạch dưới hoặc gạch ngang.";
    if (paths.has("password")) return "Mật khẩu phải có từ 8 đến 128 ký tự.";
    if (paths.has("role")) return "Vai trò không hợp lệ.";
    if (paths.has("department_id")) return "Vui lòng chọn một phòng ban đang hoạt động.";
    if (paths.has("display_name")) return "Tên hiển thị không được để trống và tối đa 200 ký tự.";
    return "Dữ liệu tạo tài khoản không hợp lệ.";
  }
  return "Không thể tạo tài khoản do lỗi hệ thống. Vui lòng thử lại.";
}

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

import AdminLayout from "../../../components/AdminLayout";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]); 
  const [departments, setDepartments] = useState<Option[]>([]);
  const [error, setError] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createRole, setCreateRole] = useState<"ADMIN" | "USER">("USER");
  const [createDepartmentId, setCreateDepartmentId] = useState("");

  const request = useCallback(async <T,>(path: string, options?: RequestInit): Promise<T> => {
    const token = sessionStorage.getItem("access_token"); 
    const response = await fetch(`${apiBase}${path}`, { 
      ...options, 
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...options?.headers } 
    }); 
    const body = await response.json().catch(() => null) as ApiErrorBody | null;
    if (!response.ok) throw new ApiRequestError(response.status, body?.error?.code ?? "REQUEST_FAILED", body?.error?.message ?? "Yêu cầu không thành công", body?.error?.details ?? []);
    return body as T;
  }, []);

  const load = useCallback(() => { 
    void request<{ data: User[] }>("/users")
      .then((body: { data: User[] }) => setUsers(body.data))
      .catch(() => setError("Không thể tải danh sách tài khoản.")); 
    void request<{ data: Option[] }>("/departments?status=ACTIVE")
      .then((body: { data: Option[] }) => setDepartments(body.data))
      .catch(() => {});
  }, [request]);

  useEffect(load, [load]);

  async function create(event: FormEvent<HTMLFormElement>) { 
    event.preventDefault(); 
    const formTarget = event.currentTarget;
    const data = Object.fromEntries(new FormData(formTarget)) as Record<string, any>; 
    if (!data.department_id) delete data.department_id; 
    setCreateBusy(true);
    setError("");
    try {
      await request("/users", { method: "POST", body: JSON.stringify(data) }); 
      formTarget.reset(); 
      setCreateRole("USER");
      setCreateDepartmentId("");
      setIsCreateOpen(false);
      load(); 
    } catch (requestError) {
      setError(createUserErrorMessage(requestError));
    } finally { setCreateBusy(false); }
  }

  async function toggle(user: User) { 
    if (user.auth_source === "NKS") { setError("Trạng thái tài khoản NKS được quản lý tại hệ thống nguồn."); return; }
    try { 
      await request(`/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ status: user.status === "ACTIVE" ? "LOCKED" : "ACTIVE" }) }); 
      load(); 
    } catch { 
      setError("Không thể thay đổi trạng thái tài khoản."); 
    } 
  }

  return (
    <AdminLayout
      title="Tài khoản"
      count={users.length}
      activePath="/admin/users"
      sidebarAction={
        <button className="primary-btn" onClick={() => { setError(""); setCreateRole("USER"); setCreateDepartmentId(""); setIsCreateOpen(true); }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
          Tạo tài khoản
        </button>
      }
    >
      <div className="table-view">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Tên hiển thị</th>
              <th>Phòng ban</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th style={{ width: "80px", textAlign: "center" }}>Hành động</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td style={{ color: "#94a3b8", fontSize: "0.85rem" }} title={user.id}>
                  {user.id.substring(0, 8)}...
                </td>
                <td style={{ fontWeight: 500, color: "white" }}>{user.display_name}</td>
                <td style={{ color: "#cbd5e1", fontSize: "0.9rem" }}>
                  {user.department_id 
                    ? (departments.find(d => d.id === user.department_id)?.name || "-") 
                    : <span style={{ color: "#64748b" }}>Không có</span>}
                </td>
                <td>
                  <span className={`badge ${user.role.toLowerCase()}`}>{user.role}</span>
                </td>
                <td>
                  <span className={`badge ${user.status.toLowerCase()}`}>{user.auth_source === "NKS" ? "NKS QUẢN LÝ" : user.status === "ACTIVE" ? "HOẠT ĐỘNG" : "BỊ KHÓA"}</span>
                </td>
                <td style={{ textAlign: "center" }}>
                  <button className="icon-btn" disabled={user.auth_source === "NKS"} onClick={() => toggle(user)} title={user.auth_source === "NKS" ? "Trạng thái do NKS quản lý" : user.status === "ACTIVE" ? "Khóa" : "Mở khóa"}>
                    {user.status === "ACTIVE" ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>
                    )}
                  </button>
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: "32px", color: "#94a3b8" }}>
                  Chưa có tài khoản nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isCreateOpen && (
        <div className="modal-overlay">
          <form className="modal" onSubmit={create}>
            <h3>Tạo tài khoản mới</h3>
            {error && <p style={{ color: "#ef4444", marginBottom: "16px" }}>{error}</p>}
            
            <label>Tên đăng nhập
              <input name="username" required minLength={3} maxLength={64} pattern="[A-Za-z0-9._-]+" title="Chỉ dùng chữ cái, số, dấu chấm, gạch dưới hoặc gạch ngang" placeholder="Ví dụ: anv..." />
            </label>
            
            <label>Mật khẩu ban đầu
              <input name="password" type="password" required minLength={8} maxLength={128} placeholder="Mật khẩu từ 8 đến 128 ký tự..." />
            </label>
            
            <label>Tên hiển thị
              <input name="display_name" required maxLength={200} placeholder="Họ và tên..." />
            </label>
            
            <label>Vai trò
              <select name="role" required value={createRole} onChange={(event) => setCreateRole(event.target.value as "ADMIN" | "USER")}>
                <option value="USER">User (Người dùng thường)</option>
                <option value="ADMIN">Admin (Quản trị viên)</option>
              </select>
            </label>
            
            <label>Phòng ban {createRole === "USER" ? "(bắt buộc)" : "(không bắt buộc)"}
              <select name="department_id" required={createRole === "USER"} value={createDepartmentId} onChange={(event) => setCreateDepartmentId(event.target.value)}>
                <option value="">-- {createRole === "USER" ? "Chọn phòng ban" : "Không phân phòng ban"} --</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                ))}
              </select>
            </label>
            
            <div className="modal-actions">
              <button type="button" className="btn-cancel" disabled={createBusy} onClick={() => setIsCreateOpen(false)}>Hủy bỏ</button>
              <button type="submit" className="btn-submit" disabled={createBusy || (createRole === "USER" && !createDepartmentId)}>{createBusy ? "Đang tạo..." : "Tạo tài khoản"}</button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
