"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

interface User { id: string; username: string; display_name: string; role: "ADMIN" | "USER"; status: "ACTIVE" | "LOCKED"; department_id: string | null }
interface Option { id: string; name: string; code: string }

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]); 
  const [departments, setDepartments] = useState<Option[]>([]);
  const [error, setError] = useState("");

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
    const data = Object.fromEntries(new FormData(formTarget)); 
    if (!data.department_id) delete data.department_id; 
    try { 
      await request("/users", { method: "POST", body: JSON.stringify(data) }); 
      formTarget.reset(); 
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
    <main className="admin">
      <header>
        <p className="eyebrow">QUẢN TRỊ</p>
        <h1>Tài khoản</h1>
        <nav className="admin-nav">
          <a href="/admin/users">Tài khoản</a>
          <a href="/admin/departments">Phòng ban</a>
          <a href="/admin/categories">Danh mục</a>
          <a href="/admin/documents">Tài liệu</a>
          <a href="#" onClick={(e) => { e.preventDefault(); sessionStorage.removeItem("access_token"); window.location.href = "/"; }}>Đăng xuất</a>
        </nav>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <section className="grid">
        <form className="card" onSubmit={create}>
          <h2>Tạo tài khoản</h2>
          <label>Tên đăng nhập<input name="username" required minLength={3} /></label>
          <label>Mật khẩu ban đầu<input name="password" type="password" required minLength={8} /></label>
          <label>Tên hiển thị<input name="display_name" required /></label>
          <label>Vai trò
            <select name="role">
              <option value="USER">User</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>
          <label>Phòng ban
            <select name="department_id">
              <option value="">-- Không phân phòng ban --</option>
              {departments.map(d => (
                <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
              ))}
            </select>
          </label>
          <button>Tạo tài khoản</button>
        </form>
        <div className="card list">
          <h2>Danh sách</h2>
          {users.map((user) => (
            <article key={user.id}>
              <div>
                <strong>{user.display_name}</strong>
                <span>@{user.username} · {user.role} · {user.status}</span>
              </div>
              <button className="secondary" onClick={() => toggle(user)}>{user.status === "ACTIVE" ? "Khóa" : "Mở khóa"}</button>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
