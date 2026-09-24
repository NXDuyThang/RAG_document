"use client";

import { useEffect, useMemo, useState } from "react";
import AdminLayout from "../../../components/AdminLayout";
import { buildLoginUrl } from "../../../components/authNavigation";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
type ShareState = "ACTIVE" | "EXPIRED" | "REVOKED" | "DOCUMENT_ARCHIVED";
type ShareSort = "created_desc" | "created_asc" | "title_asc" | "title_desc" | "state" | "expires_asc";
interface ShareRow { id: string; document_id: string; document_title: string; document_code: string | null; short_code: string | null; state: ShareState; allow_download: boolean; expires_at: string | null; created_at: string; revoked_at: string | null }
const stateLabels: Record<ShareState, string> = { ACTIVE: "Đang hoạt động", EXPIRED: "Đã hết hạn", REVOKED: "Đã thu hồi", DOCUMENT_ARCHIVED: "Tài liệu không khả dụng" };
const stateOrder: Record<ShareState, number> = { ACTIVE: 0, EXPIRED: 1, REVOKED: 2, DOCUMENT_ARCHIVED: 3 };
const date = (value: string | null) => value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Không hết hạn";

export default function AdminSharesPage() {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [sort, setSort] = useState<ShareSort>("created_desc");
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const sortedShares = useMemo(() => [...shares].sort((left, right) => {
    if (sort === "created_asc") return Date.parse(left.created_at) - Date.parse(right.created_at);
    if (sort === "title_asc") return left.document_title.localeCompare(right.document_title, "vi", { sensitivity: "base", numeric: true });
    if (sort === "title_desc") return right.document_title.localeCompare(left.document_title, "vi", { sensitivity: "base", numeric: true });
    if (sort === "state") return stateOrder[left.state] - stateOrder[right.state] || Date.parse(right.created_at) - Date.parse(left.created_at);
    if (sort === "expires_asc") {
      const leftExpiry = left.expires_at ? Date.parse(left.expires_at) : Number.POSITIVE_INFINITY;
      const rightExpiry = right.expires_at ? Date.parse(right.expires_at) : Number.POSITIVE_INFINITY;
      return leftExpiry - rightExpiry || Date.parse(right.created_at) - Date.parse(left.created_at);
    }
    return Date.parse(right.created_at) - Date.parse(left.created_at);
  }), [shares, sort]);

  async function load() {
    if (!token) { window.location.replace(buildLoginUrl(window.location)); return; }
    const response = await fetch(`${apiBase}/document-shares`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) { setError("Không thể tải danh sách chia sẻ."); return; }
    const body = await response.json() as { data: ShareRow[] };
    setShares(body.data); setError("");
  }
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function copy(share: ShareRow) {
    if (!share.short_code) { setError("Liên kết cũ không thể hiển thị lại; hãy thu hồi và tạo link mới."); return; }
    await navigator.clipboard.writeText(`${window.location.origin}/s/${share.short_code}`);
    setMessage("Đã sao chép liên kết"); setError("");
  }
  async function revoke(share: ShareRow) {
    if (!window.confirm("Ngừng chia sẻ tài liệu?\nNhững người đang có liên kết này sẽ không thể truy cập nữa.")) return;
    setBusyId(share.id);
    try {
      const response = await fetch(`${apiBase}/documents/${share.document_id}/public-share`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      setMessage("Đã ngừng chia sẻ tài liệu."); await load();
    } catch { setError("Không thể ngừng chia sẻ tài liệu."); }
    finally { setBusyId(""); }
  }

  return <AdminLayout title="Quản lý chia sẻ" count={shares.length} activePath="/admin/shares">
    {message && <p className="public-share-message" aria-live="polite">{message}</p>}
    {error && <p className="share-dialog-error" role="alert">{error}</p>}
    <div className="share-management-toolbar">
      <label htmlFor="share-sort">Sắp xếp</label>
      <select id="share-sort" value={sort} onChange={(event) => setSort(event.target.value as ShareSort)}>
        <option value="created_desc">Mới nhất</option>
        <option value="created_asc">Cũ nhất</option>
        <option value="title_asc">Tên tài liệu A–Z</option>
        <option value="title_desc">Tên tài liệu Z–A</option>
        <option value="state">Theo trạng thái</option>
        <option value="expires_asc">Hết hạn gần nhất</option>
      </select>
    </div>
    <div className="card" style={{ overflowX: "auto" }}><table className="data-table"><thead><tr><th>Tài liệu</th><th>Trạng thái</th><th>Tải xuống</th><th>Hết hạn</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead><tbody>
      {sortedShares.map((share) => <tr key={share.id}><td><a className="share-document-link" href={`/admin/documents/${share.document_id}`}><strong>{share.document_title}</strong></a>{share.document_code && <div style={{ color: "#94a3b8", marginTop: 4 }}>{share.document_code}</div>}</td><td><span className={`badge ${share.state === "ACTIVE" ? "active" : "inactive"}`}>{stateLabels[share.state]}</span></td><td>{share.allow_download ? "Có" : "Không"}</td><td>{date(share.expires_at)}</td><td>{date(share.created_at)}</td><td><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{share.state === "ACTIVE" && share.short_code && <button className="btn-secondary" type="button" onClick={() => void copy(share)}>Sao chép</button>}{share.state !== "REVOKED" && <button className="danger-btn" type="button" disabled={busyId === share.id} onClick={() => void revoke(share)}>Ngừng chia sẻ</button>}</div></td></tr>)}
      {shares.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "#94a3b8" }}>Chưa có liên kết chia sẻ.</td></tr>}
    </tbody></table></div>
  </AdminLayout>;
}
