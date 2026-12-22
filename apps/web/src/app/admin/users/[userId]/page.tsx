"use client";

import { confirmAction } from "../../../../components/confirmAction";
import AnimatedIcon from "../../../../components/AnimatedIcon";
/* eslint-disable @next/next/no-img-element -- NKS avatar URLs are runtime-owned external media. */

import type { RecentlyOpenedDocumentDto, UserDto } from "@document-rag/contracts";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "../../../../components/WorkspaceFormDialog";

interface Department { id: string; name: string; status: "ACTIVE" | "INACTIVE" }
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function UserDetailPage() {
  const { userId } = useParams<{ userId: string }>();
  const [user, setUser] = useState<UserDto | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [recentDocuments, setRecentDocuments] = useState<RecentlyOpenedDocumentDto[]>([]);
  const [activityLoading, setActivityLoading] = useState(true); const [activityError, setActivityError] = useState("");
  const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const [editOpen, setEditOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [editRole, setEditRole] = useState<"ADMIN" | "USER">("USER");
  useEffect(() => {
    const headers = { authorization: `Bearer ${sessionStorage.getItem("access_token")}` };
    void Promise.all([fetch(`${apiBase}/users/${userId}`, { headers }), fetch(`${apiBase}/departments`, { headers }), fetch(`${apiBase}/users/${userId}/recent-documents?limit=8`, { headers })])
      .then(async ([userResponse, departmentResponse, recentResponse]) => {
        if (!userResponse.ok) throw new Error(userResponse.status === 404 ? "Không tìm thấy người dùng." : "Không thể tải người dùng.");
        setUser((await userResponse.json() as { data: UserDto }).data);
        if (departmentResponse.ok) setDepartments((await departmentResponse.json() as { data: Department[] }).data);
        if (recentResponse.ok) setRecentDocuments((await recentResponse.json() as { data: RecentlyOpenedDocumentDto[] }).data); else setActivityError("Không thể tải hoạt động gần đây.");
      }).catch((reason) => setError(reason instanceof Error ? reason.message : "Không thể tải người dùng.")).finally(() => setActivityLoading(false));
  }, [userId]);
  const department = departments.find((item) => item.id === user?.department_id);

  function openEdit() {
    if (!user || user.auth_source !== "LOCAL") return;
    setError(""); setMessage(""); setEditRole(user.role); setEditOpen(true);
  }

  async function updateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const values = new FormData(event.currentTarget); const password = String(values.get("password") ?? "");
    const payload: Record<string, string | null> = {
      display_name: String(values.get("display_name") ?? "").trim(),
      email: String(values.get("email") ?? "").trim() || null,
      role: editRole,
      department_id: editRole === "USER" ? String(values.get("department_id") ?? "") || null : null,
    };
    if (password) payload.password = password;
    setBusy(true); setError(""); setMessage("");
    try {
      const updated = await requestUser(`/users/${user.id}`, "PATCH", payload);
      setUser(updated); setEditOpen(false); setMessage("Đã cập nhật tài khoản.");
    } catch (reason) { setError(requestError(reason, "Không thể cập nhật tài khoản.")); }
    finally { setBusy(false); }
  }

  async function changeStatus() {
    if (!user || user.auth_source !== "LOCAL") return;
    const nextStatus = user.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
    const action = nextStatus === "LOCKED" ? "khóa" : "mở khóa";
    if (!await confirmAction(`Bạn có chắc muốn ${action} tài khoản ${user.display_name}?`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const updated = await requestUser(`/users/${user.id}/status`, "PATCH", { status: nextStatus });
      setUser(updated); setMessage(`Đã ${action} tài khoản.`);
    } catch (reason) { setError(requestError(reason, `Không thể ${action} tài khoản.`)); }
    finally { setBusy(false); }
  }

  return <AdminLayout title="Chi tiết tài khoản" activePath="/admin/users">
    <Link href="/admin/users" className="user-detail-back"><AnimatedIcon name="arrow" direction="left" size={20} /> Danh sách người dùng</Link>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p className="success" role="status">{message}</p>}
    {!user && !error && <p className="user-list-state">Đang tải thông tin...</p>}
    {user && <div className="user-detail-page">
      <section className="user-detail-hero"><div className="user-detail-avatar">{user.avatar_url ? <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : user.display_name.charAt(0).toUpperCase()}</div><div className="user-detail-summary"><h2>{user.display_name}</h2><p>{user.email || `@${user.username}`}</p><div className="user-detail-badges"><span className={`badge ${user.role.toLowerCase()}`}>{user.role === "ADMIN" ? "Quản trị viên" : "Nhân viên"}</span><span className={`badge ${user.status.toLowerCase()}`}>{user.status === "ACTIVE" ? "Hoạt động" : "Bị khóa"}</span></div></div>{user.auth_source === "LOCAL" ? <div className="user-detail-actions"><button type="button" className="secondary-button" disabled={busy} onClick={openEdit}>Chỉnh sửa</button><button type="button" className={user.status === "ACTIVE" ? "danger-btn" : "primary-btn"} disabled={busy} onClick={() => void changeStatus()}>{busy ? "Đang xử lý…" : user.status === "ACTIVE" ? "Khóa tài khoản" : "Mở khóa"}</button></div> : <p className="user-detail-managed-note">Tài khoản do NKS quản lý</p>}</section>
      <section className="user-detail-card"><h3>Thông tin tài khoản</h3><dl>
        <Item label="Họ tên" value={user.display_name} /><Item label="Email" value={user.email || "Chưa cập nhật"} />
        <Item label="Phòng ban" value={department ? `${department.name}${department.status === "INACTIVE" ? " (Ngừng hoạt động)" : ""}` : "Không có"} />
        <Item label="Vai trò ứng dụng" value={user.role === "ADMIN" ? "Quản trị viên" : "Nhân viên"} /><Item label="Nguồn tài khoản" value={user.auth_source === "NKS" ? "Hệ thống tài khoản NKS" : "Nội bộ ứng dụng"} />
        <Item label="Trạng thái" value={user.status === "ACTIVE" ? "Hoạt động" : "Bị khóa"} />
        <Item label="Hoạt động gần nhất" value={date(user.last_login_at)} />
      </dl></section>
      <section className="user-detail-card"><h3>Hoạt động gần đây</h3>{activityLoading ? <p className="user-activity-empty">Đang tải hoạt động...</p> : activityError ? <p className="error" role="alert">{activityError}</p> : recentDocuments.length === 0 ? <p className="user-activity-empty">Người dùng chưa xem tài liệu nào gần đây.</p> : <div className="user-activity-list">{recentDocuments.map((document) => <Link key={document.id} href={`/admin/documents/${document.id}`} className="user-activity-item"><span><strong>{document.title}</strong><small>{document.document_code || document.file_type}</small></span><time dateTime={document.recently_opened_at}>{relativeDate(document.recently_opened_at)}</time></Link>)}</div>}</section>
    </div>}
    {user && editOpen && <WorkspaceFormDialog titleId="user-edit-title" busy={busy} onClose={() => { setEditOpen(false); setError(""); }}><form className="modal user-edit-form" onSubmit={updateUser}>
      <WorkspaceDialogHeader titleId="user-edit-title" busy={busy} onClose={() => { setEditOpen(false); setError(""); }}>Chỉnh sửa tài khoản</WorkspaceDialogHeader>
      <p className="form-help">Bỏ trống mật khẩu mới nếu không muốn thay đổi mật khẩu hiện tại.</p>
      <label>Username<input value={user.username} disabled /></label>
      <label>Họ tên<input name="display_name" defaultValue={user.display_name} required maxLength={200} /></label>
      <label>Email<input name="email" type="email" defaultValue={user.email ?? ""} maxLength={254} /></label>
      <label>Vai trò<select name="role" value={editRole} onChange={(event) => setEditRole(event.target.value as "ADMIN" | "USER")}><option value="USER">User</option><option value="ADMIN">Admin</option></select></label>
      <label>Phòng ban<select name="department_id" defaultValue={user.department_id ?? ""} required={editRole === "USER"} disabled={editRole === "ADMIN"}><option value="">{editRole === "USER" ? "Chọn phòng ban" : "Không áp dụng"}</option>{departments.filter((item) => item.status === "ACTIVE" || item.id === user.department_id).map((item) => <option key={item.id} value={item.id}>{item.name}{item.status === "INACTIVE" ? " (Ngừng hoạt động)" : ""}</option>)}</select></label>
      <label>Mật khẩu mới<input name="password" type="password" minLength={8} maxLength={128} autoComplete="new-password" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="modal-actions workspace-dialog-actions"><button type="button" className="btn-cancel" disabled={busy} onClick={() => { setEditOpen(false); setError(""); }}>Hủy</button><button type="submit" className="btn-submit" data-dialog-action="primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu thay đổi"}</button></div>
    </form></WorkspaceFormDialog>}
  </AdminLayout>;
}
function Item({ label, value }: { label: string; value: string }) { return <div><dt>{label}</dt><dd>{value}</dd></div>; }
function date(value: string | null) { return value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Chưa có"; }
function relativeDate(value: string) { const timestamp = new Date(value).getTime(); const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000)); if (minutes < 1) return "Vừa xem"; if (minutes < 60) return `${minutes} phút trước`; const hours = Math.floor(minutes / 60); if (hours < 24) return `${hours} giờ trước`; const days = Math.floor(hours / 24); return days < 7 ? `${days} ngày trước` : date(value); }
async function requestUser(path: string, method: "PATCH", body: Record<string, string | null>): Promise<UserDto> {
  const response = await fetch(`${apiBase}${path}`, { method, headers: { authorization: `Bearer ${sessionStorage.getItem("access_token")}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => null) as { data?: UserDto; error?: { message?: string } } | null;
  if (!response.ok || !payload?.data) throw new Error(payload?.error?.message || "Yêu cầu không thành công.");
  return payload.data;
}
function requestError(reason: unknown, fallback: string) { return reason instanceof Error && reason.message ? reason.message : fallback; }
