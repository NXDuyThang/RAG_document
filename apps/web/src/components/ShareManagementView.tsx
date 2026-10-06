"use client";

import { useEffect, useMemo, useState } from "react";
import AdminLayout from "./AdminLayout";
import UserLayout from "./UserLayout";
import { buildLoginUrl } from "./authNavigation";
import { canRevokePublicShare, type ShareState } from "./shareManagement";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
type ShareSort = "created_desc" | "created_asc" | "title_asc" | "title_desc" | "state" | "expires_asc";
interface ShareRow {
  id: string;
  document_id: string;
  document_title: string;
  document_code: string | null;
  short_code: string | null;
  state: ShareState;
  allow_download: boolean;
  allow_audio?: boolean;
  allow_audio_download?: boolean;
  expires_at: string | null;
  created_at: string;
  revoked_at: string | null;
  shared_by?: { display_name: string; username: string; email: string | null } | null;
}

const stateLabels: Record<ShareState, string> = { ACTIVE: "Đang hoạt động", EXPIRED: "Đã hết hạn", REVOKED: "Đã thu hồi", DOCUMENT_ARCHIVED: "Tài liệu không khả dụng" };
const stateOrder: Record<ShareState, number> = { ACTIVE: 0, EXPIRED: 1, REVOKED: 2, DOCUMENT_ARCHIVED: 3 };
const date = (value: string | null) => value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Không hết hạn";

export default function ShareManagementView({ admin = false }: { admin?: boolean }) {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);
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
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/document-shares`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      const body = await response.json() as { data: ShareRow[] };
      setShares(body.data); setError("");
    } catch { setError("Không thể tải danh sách chia sẻ."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function copy(share: ShareRow) {
    if (!share.short_code) { setError("Liên kết cũ không thể hiển thị lại."); return; }
    try { await navigator.clipboard.writeText(`${window.location.origin}/s/${share.short_code}`); setMessage("Đã sao chép liên kết"); setError(""); }
    catch { setError("Không thể sao chép liên kết. Hãy thử lại trên trình duyệt hỗ trợ Clipboard."); }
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

  const Layout = admin ? AdminLayout : UserLayout;
  const title = admin ? "Quản lý chia sẻ" : "Liên kết đã chia sẻ";
  const documentPath = admin ? "/admin/documents" : "/documents";
  const activePath = admin ? "/admin/shares" : "/shares";
  return <Layout title={title} count={shares.length} activePath={activePath}>
    <section className={`share-management-page ${admin ? "is-admin" : "is-user"}`}>
    <p className="share-management-description">{admin ? "Danh sách liên kết của toàn hệ thống, kèm tài khoản đã tạo liên kết." : "Danh sách các liên kết do bạn chia sẻ."}</p>
    {message && <p className="public-share-message" aria-live="polite">{message}</p>}
    {error && <p className="share-dialog-error" role="alert">{error}</p>}
    <div className="share-management-toolbar"><label htmlFor="share-sort">Sắp xếp</label><select id="share-sort" value={sort} onChange={(event) => setSort(event.target.value as ShareSort)}><option value="created_desc">Mới nhất</option><option value="created_asc">Cũ nhất</option><option value="title_asc">Tên tài liệu A–Z</option><option value="title_desc">Tên tài liệu Z–A</option><option value="state">Theo trạng thái</option><option value="expires_asc">Hết hạn gần nhất</option></select></div>
    <div className="card share-management-table-wrap" style={{ overflowX: "auto" }}><table className="data-table share-management-table"><thead><tr><th>Tài liệu</th>{admin && <th>Người chia sẻ</th>}<th>Trạng thái</th><th>Tải bản gốc</th><th>Âm thanh</th><th>Hết hạn</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead><tbody>
      {sortedShares.map((share) => <tr key={share.id}><td><a className="share-document-link" href={`${documentPath}/${share.document_id}`}><strong>{share.document_title}</strong></a>{share.document_code && <div style={{ color: "#94a3b8", marginTop: 4 }}>{share.document_code}</div>}</td>{admin && <td>{share.shared_by ? <><strong>{share.shared_by.display_name}</strong><small className="share-actor-meta">{share.shared_by.email || share.shared_by.username}</small></> : "Tài khoản không còn tồn tại"}</td>}<td><span className={`badge share-state-badge ${share.state === "ACTIVE" ? "active" : "inactive"}`}>{stateLabels[share.state]}</span></td><td>{share.allow_download ? "Có" : "Không"}</td><td>{share.allow_audio ? share.allow_audio_download ? "Nghe và tải" : "Chỉ nghe" : "Không"}</td><td>{date(share.expires_at)}</td><td>{date(share.created_at)}</td><td className="share-management-actions-cell"><div className="share-management-actions">{share.state === "ACTIVE" && share.short_code && <button className="btn-secondary share-copy-button" type="button" title="Sao chép liên kết" aria-label={`Sao chép liên kết: ${share.document_title}`} onClick={() => void copy(share)}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></button>}{admin && canRevokePublicShare(share.state) && <button className="danger-btn" type="button" disabled={busyId === share.id} onClick={() => void revoke(share)}>{busyId === share.id ? "Đang xử lý…" : "Ngừng chia sẻ"}</button>}</div></td></tr>)}
      {!loading && shares.length === 0 && <tr><td colSpan={admin ? 8 : 7} style={{ textAlign: "center", color: "#94a3b8" }}>{admin ? "Chưa có liên kết chia sẻ trong hệ thống." : "Bạn chưa chia sẻ liên kết nào."}</td></tr>}
      {loading && <tr><td colSpan={admin ? 8 : 7} style={{ textAlign: "center", color: "#94a3b8" }}>Đang tải danh sách…</td></tr>}
    </tbody></table></div>
    </section>
  </Layout>;
}
