"use client";
/* eslint-disable @next/next/no-img-element -- NKS avatar URLs are runtime-owned external media. */

import type { UserDto } from "@document-rag/contracts";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import AdminLayout from "../../../components/AdminLayout";
import UserCreateDialog from "../../../components/UserCreateDialog";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "../../../components/WorkspaceFormDialog";
import { ControlIcon } from "../../../components/ControlIcon";
import styles from "../directory.module.css";

interface Department { id: string; name: string; code: string; status: "ACTIVE" | "INACTIVE" }
interface Meta { page: number; limit: number; total: number; total_pages: number }
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function UsersPage() {
  const [users, setUsers] = useState<UserDto[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 10, total: 0, total_pages: 0 });
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const filterTitle = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [compactFilters, setCompactFilters] = useState(false);
  useEffect(() => {
    const media = matchMedia("(max-width:1099px)");
    const update = () => {
      setCompactFilters(media.matches);
      if (!media.matches) setFilterOpen(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [query, setQuery] = useState(""); const [submittedQuery, setSubmittedQuery] = useState("");
  const [department, setDepartment] = useState(""); const [role, setRole] = useState(""); const [status, setStatus] = useState("");
  const [sort, setSort] = useState("last_activity_at:desc"); const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");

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

  const filterOptions = <>
      <Filter label="Phòng ban" icon="building" value={department} onChange={(value) => { setDepartment(value); setPage(1); }} options={departments.map((item) => ({ value: item.id, label: `${item.name}${item.status === "INACTIVE" ? " (Ngừng hoạt động)" : ""}` }))} empty="Tất cả" />
      <Filter label="Vai trò" icon="shield" value={role} onChange={(value) => { setRole(value); setPage(1); }} options={[{ value: "ADMIN", label: "Quản trị viên" }, { value: "USER", label: "Nhân viên" }]} empty="Tất cả" />
      <Filter label="Trạng thái" icon="check" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "ACTIVE", label: "Hoạt động" }, { value: "LOCKED", label: "Bị khóa" }]} empty="Tất cả" />
      <Filter label="Sắp xếp" icon="sort" value={sort} onChange={(value) => { setSort(value); setPage(1); }} options={[{ value: "last_activity_at:desc", label: "Mới hoạt động" }, { value: "display_name:asc", label: "Tên A–Z" }, { value: "display_name:desc", label: "Tên Z–A" }]} />
      <button type="button" className="btn-secondary" onClick={() => {
        setQuery(""); setSubmittedQuery(""); setRole(""); setStatus(""); setDepartment(""); setPage(1); setSort("last_activity_at:desc");
      }}>Đặt lại</button>
  </>;
  return <AdminLayout title="Tài khoản" count={loading ? undefined : meta.total} activePath="/admin/users" pageActions={<UserCreateDialog apiBase={apiBase} departments={departments} onCreated={load} />}>
    <form className={styles.filters + " account-filters"} onSubmit={applySearch} aria-label="Tìm và lọc tài khoản">
      <div className={styles.search}>
        <label className={styles.searchInput}><ControlIcon name="search" /><span className="sr-only">Tìm tài khoản</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tên, email, tên đăng nhập" maxLength={200} /></label>
        <button type="submit" className="primary-btn">Tìm</button>
      </div>
      {compactFilters ? <>
        <button ref={filterTrigger} type="button" className="account-filter-toggle" aria-haspopup="dialog" aria-expanded={filterOpen} onClick={() => setFilterOpen(true)}>Bộ lọc</button>
        {filterOpen && <WorkspaceFormDialog dialogClassName="account-filter-sheet" titleId={filterTitle} onClose={() => setFilterOpen(false)} returnFocus={filterTrigger}>
          <WorkspaceDialogHeader titleId={filterTitle} onClose={() => setFilterOpen(false)}>Bộ lọc tài khoản</WorkspaceDialogHeader>
          {filterOptions}
        </WorkspaceFormDialog>}
      </> : filterOptions}
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <section className={styles.panel} aria-label="Danh sách tài khoản">
      <div className={styles.scroll} role="region" aria-label="Bảng tài khoản" tabIndex={0}><table className={`${styles.table} ${styles.accounts}`} aria-busy={loading}><thead><tr><th>Người dùng</th><th>Phòng ban</th><th>Vai trò</th><th>Trạng thái</th><th>Hoạt động gần nhất</th></tr></thead><tbody>
      {!loading && users.map((user) => { const dept = departments.find((item) => item.id === user.department_id); return <tr key={user.id}>
        <td><Link href={`/admin/users/${user.id}`} className={`${styles.identity} ${styles.accountLink}`}><Avatar user={user} /><span><strong>{user.display_name}</strong><small>{user.email || `@${user.username}`}</small></span><ControlIcon name="next" /></Link></td>
        <td>{dept ? <>{dept.name}{dept.status === "INACTIVE" && <small className={styles.secondaryText}>Ngừng hoạt động</small>}</> : <span className={styles.muted}>Không có</span>}</td>
        <td><span className={`hub-badge ${styles.role} ${user.role === "ADMIN" ? styles.admin : ""}`}><ControlIcon name={user.role === "ADMIN" ? "shield" : "users"} />{user.role === "ADMIN" ? "Quản trị viên" : "Nhân viên"}</span></td>
        <td><span className={`hub-badge ${styles.status} ${user.status === "ACTIVE" ? styles.active : styles.locked}`}>{user.status === "ACTIVE" ? "Hoạt động" : "Bị khóa"}</span></td>
        <td>{formatDate(user.last_login_at, "Chưa có hoạt động")}</td>
      </tr>; })}
      {(loading || users.length === 0) && <tr><td colSpan={5} className={styles.empty}><div role="status"><ControlIcon name="users" />{loading ? "Đang tải danh sách…" : error ? "Không thể hiển thị danh sách tài khoản." : "Không có tài khoản phù hợp."}</div></td></tr>}
      </tbody></table></div>
      <nav className={styles.pagination} aria-label="Phân trang tài khoản">
        <span>{loading ? "—" : `${meta.total} tài khoản · Trang ${meta.page}/${Math.max(meta.total_pages, 1)}`}</span>
        <div>
          <button type="button" className={styles.iconButton} aria-label="Trang trước" title="Trang trước" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}><ControlIcon name="previous" /></button>
          <button type="button" className={styles.iconButton} aria-label="Trang sau" title="Trang sau" disabled={page >= meta.total_pages || loading} onClick={() => setPage((value) => value + 1)}><ControlIcon name="next" /></button>
        </div>
      </nav>
    </section>
  </AdminLayout>;
}

function Filter({ label, icon, value, onChange, options, empty }: { label: string; icon: "building" | "shield" | "check" | "sort"; value: string; onChange(value: string): void; options: { value: string; label: string }[]; empty?: string }) {
  const id = useId();
  return <div className={styles.filter}>
    <label htmlFor={id}><ControlIcon name={icon} />{label}</label>
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
    </select>
  </div>;
}
function Avatar({ user }: { user: UserDto }) {
  const [failed, setFailed] = useState("");
  return user.avatar_url && failed !== user.avatar_url ? <img onError={() => setFailed(user.avatar_url ?? "")} className={styles.avatar} src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : <span className={`${styles.mark} ${styles.avatar}`} aria-hidden="true">{user.display_name.charAt(0).toLocaleUpperCase("vi") || "U"}</span>; }
function formatDate(value: string | null, fallback: string) { return value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : fallback; }
