"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

interface User { id: string; username: string; display_name: string; role: "ADMIN" | "USER"; status: "ACTIVE" | "LOCKED"; department_id: string | null }
interface Option { id: string; name: string; code: string }

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

import AdminLayout from "../../../components/AdminLayout";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]); 
  const [departments, setDepartments] = useState<Option[]>([]);
  const [error, setError] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const request = useCallback(async (path: string, options?: RequestInit) => { 
    const token = sessionStorage.getItem("access_token"); 
    const response = await fetch(`${apiBase}${path}`, { 
      ...options, 
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...options?.headers } 
    }); 
    if (!response.ok) throw new Error(); 
    return response.json(); 
  }, []);

  const load = useCallback(() => { 
    void request("/users")
      .then((body: { data: User[] }) => setUsers(body.data))
      .catch(() => setError("Không thể tải danh sách tài khoản.")); 
    void request("/departments?status=ACTIVE")
      .then((body: { data: Option[] }) => setDepartments(body.data))
      .catch(() => {});
  }, [request]);

  useEffect(load, [load]);

  async function create(event: FormEvent<HTMLFormElement>) { 
    event.preventDefault(); 
    const formTarget = event.currentTarget;
    const data = Object.fromEntries(new FormData(formTarget)) as Record<string, any>; 
    
    if (data.department_name) {
      const dept = departments.find(d => `${d.code} — ${d.name}` === data.department_name);
      if (dept) { data.department_id = dept.id; } else { data.department_id = data.department_name; }
      delete data.department_name;
    }
    
    if (data.role_name) {
      if (data.role_name === "Admin (Quản trị viên)") data.role = "ADMIN";
      else if (data.role_name === "User (Người dùng thường)") data.role = "USER";
      else data.role = data.role_name;
      delete data.role_name;
    }

    if (!data.department_id) delete data.department_id; 
    try { 
      await request("/users", { method: "POST", body: JSON.stringify(data) }); 
      formTarget.reset(); 
      setIsCreateOpen(false);
      load(); 
    } catch { 
      setError("Không thể tạo tài khoản. Kiểm tra dữ liệu hoặc quyền truy cập."); 
    } 
  }

  async function toggle(user: User) { 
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
        <button className="primary-btn" onClick={() => setIsCreateOpen(true)}>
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
              <th>Tên đăng nhập</th>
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
                <td style={{ color: "#cbd5e1" }}>@{user.username}</td>
                <td style={{ color: "#cbd5e1", fontSize: "0.9rem" }}>
                  {user.department_id 
                    ? (departments.find(d => d.id === user.department_id)?.name || "-") 
                    : <span style={{ color: "#64748b" }}>Không có</span>}
                </td>
                <td>
                  <span className={`badge ${user.role.toLowerCase()}`}>{user.role}</span>
                </td>
                <td>
                  <span className={`badge ${user.status.toLowerCase()}`}>{user.status === "ACTIVE" ? "HOẠT ĐỘNG" : "BỊ KHÓA"}</span>
                </td>
                <td style={{ textAlign: "center" }}>
                  <button className="icon-btn" onClick={() => toggle(user)} title={user.status === "ACTIVE" ? "Khóa" : "Mở khóa"}>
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
                <td colSpan={7} style={{ textAlign: "center", padding: "32px", color: "#94a3b8" }}>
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
              <input name="username" required minLength={3} placeholder="Ví dụ: anv..." />
            </label>
            
            <label>Mật khẩu ban đầu
              <input name="password" type="password" required minLength={8} placeholder="Mật khẩu ít nhất 8 ký tự..." />
            </label>
            
            <label>Tên hiển thị
              <input name="display_name" required placeholder="Họ và tên..." />
            </label>
            
            <label>Vai trò
              <input name="role_name" required list="role-suggestions" placeholder="Chọn vai trò..." autoComplete="off" />
              <datalist id="role-suggestions">
                <option value="User (Người dùng thường)" />
                <option value="Admin (Quản trị viên)" />
              </datalist>
            </label>
            
            <label>Phòng ban
              <input name="department_name" list="department-suggestions" placeholder="-- Không phân phòng ban --" autoComplete="off" />
              <datalist id="department-suggestions">
                {departments.map(d => (
                  <option key={d.id} value={`${d.code} — ${d.name}`} />
                ))}
              </datalist>
            </label>
            
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setIsCreateOpen(false)}>Hủy bỏ</button>
              <button type="submit" className="btn-submit">Tạo tài khoản</button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
