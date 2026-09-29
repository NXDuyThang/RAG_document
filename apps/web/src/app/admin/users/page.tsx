"use client";
/* eslint-disable @next/next/no-img-element -- NKS avatar URLs are runtime-owned external media. */

import type { UserDto } from "@document-rag/contracts";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import AdminLayout from "../../../components/AdminLayout";

interface Department { id: string; name: string; code: string; status: "ACTIVE" | "INACTIVE" }
interface Meta { page: number; limit: number; total: number; total_pages: number }
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function UsersPage() {
  const [users, setUsers] = useState<UserDto[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 10, total: 0, total_pages: 0 });
  const [query, setQuery] = useState(""); const [submittedQuery, setSubmittedQuery] = useState("");
  const [department, setDepartment] = useState(""); const [role, setRole] = useState(""); const [status, setStatus] = useState("");
  const [sort, setSort] = useState("last_activity_at:desc"); const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false); const [createBusy, setCreateBusy] = useState(false); const [createRole, setCreateRole] = useState<"ADMIN" | "USER">("USER");

  const request = useCallback(async <T,>(path: string, options?: RequestInit): Promise<T> => {
    const response = await fetch(`${apiBase}${path}`, { ...options, headers: { authorization: `Bearer ${sessionStorage.getItem("access_token")}`, ...(options?.body ? { "content-type": "application/json" } : {}), ...options?.headers } });
    const body = await response.json().catch(() => null) as ({ error?: { message?: string } } & T) | null;
    if (!response.ok) throw new Error(body?.error?.message ?? "Yêu cầu không thành công");
    return body as T;
  }, []);
  useEffect(() => { void request<{ data: Department[] }>("/departments").then((body) => setDepartments(body.data)).catch(() => setError("Không thể tải danh sách phòng ban.")); }, [request]);
  const searchParams = useMemo(() => {
    const [sortBy = "last_activity_at", sortOrder = "desc"] = sort.split(":"); const params = new URLSearchParams({ page: String(page), limit: "10", sort_by: sortBy, sort_order: sortOrder });
    if (submittedQuery) params.set("query", submittedQuery); if (department) params.set("department_id", department); if (role) params.set("role", role); if (status) params.set("status", status);
    return params;
  }, [department, page, role, sort, status, submittedQuery]);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const body = await request<{ data: UserDto[]; meta: Meta }>(`/users?${searchParams}`); setUsers(body.data); setMeta(body.meta); } catch { setError("Không thể tải danh sách tài khoản."); } finally { setLoading(false); }
  }, [request, searchParams]);
  useEffect(() => { void load(); }, [load]);

  function applySearch(event: FormEvent) { event.preventDefault(); setPage(1); setSubmittedQuery(query.trim()); }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form)); if (!data.department_id) delete data.department_id;
    setCreateBusy(true); setError("");
    try { await request("/users", { method: "POST", body: JSON.stringify(data) }); form.reset(); setCreateOpen(false); setCreateRole("USER"); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Không thể tạo tài khoản."); } finally { setCreateBusy(false); }
  }

  return <AdminLayout title="Tài khoản" count={meta.total} activePath="/admin/users" sidebarAction={<button className="primary-btn" onClick={() => setCreateOpen(true)}>+ Tạo tài khoản</button>}>
    <form className="user-list-toolbar" onSubmit={applySearch}>
      <label className="user-search"><span className="sr-only">Tìm người dùng</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên, email hoặc username" maxLength={200} /><button type="submit">Tìm</button></label>
      <Filter label="Lọc phòng ban" value={department} onChange={(value) => { setDepartment(value); setPage(1); }} options={departments.map((item) => ({ value: item.id, label: `${item.name}${item.status === "INACTIVE" ? " (Ngừng hoạt động)" : ""}` }))} empty="Tất cả phòng ban" />
      <Filter label="Lọc vai trò" value={role} onChange={(value) => { setRole(value); setPage(1); }} options={[{ value: "ADMIN", label: "Admin" }, { value: "USER", label: "User" }]} empty="Tất cả vai trò" />
      <Filter label="Lọc trạng thái" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "ACTIVE", label: "Hoạt động" }, { value: "LOCKED", label: "Bị khóa" }]} empty="Tất cả trạng thái" />
      <Filter label="Sắp xếp" value={sort} onChange={(value) => { setSort(value); setPage(1); }} options={[{ value: "last_activity_at:desc", label: "Hoạt động gần nhất" }, { value: "display_name:asc", label: "Tên A–Z" }, { value: "display_name:desc", label: "Tên Z–A" }]} />
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="table-view"><table className="data-table"><thead><tr><th>Người dùng</th><th>Phòng ban</th><th>Vai trò</th><th>Trạng thái</th><th>Hoạt động gần nhất</th></tr></thead><tbody>
      {!loading && users.map((user) => { const dept = departments.find((item) => item.id === user.department_id); return <tr key={user.id} className="user-row">
        <td><Link href={`/admin/users/${user.id}`} className="user-cell"><Avatar user={user} /><span><strong>{user.display_name}</strong><small>{user.email || `@${user.username}`}</small></span></Link></td>
        <td>{dept ? <>{dept.name}{dept.status === "INACTIVE" && <small className="inactive-department">Ngừng hoạt động</small>}</> : "Không có"}</td>
        <td><span className={`badge ${user.role.toLowerCase()}`}>{user.role}</span></td>
        <td><span className={`badge ${user.status.toLowerCase()}`}>{user.status === "ACTIVE" ? "Hoạt động" : "Bị khóa"}</span></td>
        <td>{formatDate(user.last_login_at, "Chưa có hoạt động")}</td>
      </tr>; })}
      {loading && <tr><td colSpan={5} className="user-list-state">Đang tải danh sách...</td></tr>}
      {!loading && users.length === 0 && <tr><td colSpan={5} className="user-list-state">Không có người dùng phù hợp với bộ lọc.</td></tr>}
    </tbody></table></div>
    <nav className="user-pagination" aria-label="Phân trang"><span>Trang {meta.page}/{Math.max(meta.total_pages, 1)} · {meta.total} người dùng</span><div><button disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Trước</button><button disabled={page >= meta.total_pages || loading} onClick={() => setPage((value) => value + 1)}>Sau</button></div></nav>
    {createOpen && <div className="modal-overlay"><form className="modal" onSubmit={create}><h3>Tạo tài khoản nội bộ</h3><p className="form-help">Tài khoản tạo tại đây thuộc nguồn LOCAL, không thay đổi tài khoản NKS.</p><label>Username<input name="username" required minLength={3} maxLength={64} pattern="[A-Za-z0-9._-]+" /></label><label>Mật khẩu ban đầu<input name="password" type="password" required minLength={8} maxLength={128} /></label><label>Họ tên<input name="display_name" required maxLength={200} /></label><label>Email<input name="email" type="email" maxLength={254} /></label><label>Vai trò<select name="role" value={createRole} onChange={(event) => setCreateRole(event.target.value as "ADMIN" | "USER")}><option value="USER">User</option><option value="ADMIN">Admin</option></select></label><label>Phòng ban<select name="department_id" required={createRole === "USER"}><option value="">Chọn phòng ban</option>{departments.filter((item) => item.status === "ACTIVE").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div className="modal-actions"><button type="button" className="btn-cancel" onClick={() => setCreateOpen(false)} disabled={createBusy}>Hủy</button><button type="submit" className="btn-submit" disabled={createBusy}>{createBusy ? "Đang tạo..." : "Tạo tài khoản"}</button></div></form></div>}
  </AdminLayout>;
}

function Filter({ label, value, onChange, options, empty }: { label: string; value: string; onChange(value: string): void; options: { value: string; label: string }[]; empty?: string }) { return <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{empty !== undefined && <option value="">{empty}</option>}{options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>; }
function Avatar({ user }: { user: UserDto }) { return user.avatar_url ? <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : <span className="user-avatar-fallback" aria-hidden="true">{user.display_name.charAt(0).toLocaleUpperCase("vi") || "U"}</span>; }
function formatDate(value: string | null, fallback: string) { return value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : fallback; }
