"use client";

import { confirmAction } from "./confirmAction";
import AnimatedIcon from "./AnimatedIcon";

import { useEffect, useMemo, useState } from "react";
import AdminLayout from "./AdminLayout";
import UserLayout from "./UserLayout";
import { buildLoginUrl } from "./authNavigation";
import { canRevokePublicShare, type ShareState } from "./shareManagement";
import { ControlIcon } from "./ControlIcon";
import DocumentShareDialog from "./DocumentShareDialog";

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

const stateLabels: Record<ShareState, string> = { ACTIVE: "Đang hoạt động", EXPIRED: "Đã hết hạn", REVOKED: "Đã thu hồi", DOCUMENT_ARCHIVED: "Tài liệu không khả dụng", APPROVAL_REQUIRED: "Cần Admin duyệt lại" };
const stateOrder: Record<ShareState, number> = { ACTIVE: 0, APPROVAL_REQUIRED: 1, EXPIRED: 2, REVOKED: 3, DOCUMENT_ARCHIVED: 4 };
const stateIcons = { ACTIVE: "check", EXPIRED: "replay", REVOKED: "lock", DOCUMENT_ARCHIVED: "folder", APPROVAL_REQUIRED: "warning" } as const;
const date = (value: string | null) => value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Không hết hạn";

export default function ShareManagementView({ admin = false }: { admin?: boolean }) {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<ShareSort>("created_desc");
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const [query, setQuery] = useState("");
  const [state, setState] = useState("ACTIVE");
  const [page, setPage] = useState(1);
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
    if (!await confirmAction("Ngừng chia sẻ tài liệu?\nNhững người đang có liên kết này sẽ không thể truy cập nữa.")) return;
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
  const search = query.trim().toLocaleLowerCase("vi");
  const matches = sortedShares.filter(item => (!state || item.state === state) &&
    [item.document_title, item.document_code].some(value => value?.toLocaleLowerCase("vi").includes(search)));
  const pages = Math.max(1, Math.ceil(matches.length / 10));
  const currentPage = Math.min(page, pages);
  return <Layout title={title} activePath={activePath}>
    <section className={`share-management-page ${admin ? "is-admin" : "is-user"}`} aria-labelledby="share-list-heading">
      {!loading && !error && <div className="share-overview">
        <div><span className="feature-icon"><ControlIcon name="link" /></span><dl><dt>Tổng liên kết</dt><dd>{shares.length}</dd></dl></div>
        <div><span className="feature-icon is-positive"><AnimatedIcon name="check" size={20} /></span><dl><dt>Đang hoạt động</dt><dd>{shares.filter((share) => share.state === "ACTIVE").length}</dd></dl></div>
        <div><span className="feature-icon"><AnimatedIcon name="warning" size={20} /></span><dl><dt>Cần duyệt lại</dt><dd>{shares.filter((share) => share.state === "APPROVAL_REQUIRED").length}</dd></dl></div>
      </div>}
      {message && <p className="public-share-message" role="status">{message}</p>}
      {error && <p className="share-dialog-error" role="alert">{error}</p>}
      <div className="feature-panel share-register">
        <div className="feature-panel-heading">
          <h2 id="share-list-heading">{admin ? "Liên kết chia sẻ ra ngoài" : "Liên kết của bạn"}</h2>
          <div className="share-management-toolbar">
            <label htmlFor="share-sort"><AnimatedIcon name="list" size={16} />Sắp xếp</label>
            <select id="share-sort" value={sort} onChange={(event) => { setSort(event.target.value as ShareSort); setPage(1); }}><option value="created_desc">Mới nhất</option><option value="created_asc">Cũ nhất</option><option value="title_asc">Tên tài liệu A–Z</option><option value="title_desc">Tên tài liệu Z–A</option><option value="state">Theo trạng thái</option><option value="expires_asc">Hết hạn gần nhất</option></select>
          </div>
        </div>
        <div className="share-register-filters">
          <input type="search" aria-label="Tìm theo tên hoặc mã tài liệu" placeholder="Tìm tên hoặc mã tài liệu" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
          <select aria-label="Trạng thái liên kết" value={state} onChange={event => { setState(event.target.value); setPage(1); }}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(stateLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="share-management-table-wrap" role="region" aria-labelledby="share-list-heading" tabIndex={0}>
          <table className="data-table share-management-table">
            <thead><tr><th scope="col">Tài liệu</th>{admin && <th scope="col">Người chia sẻ</th>}<th scope="col">Trạng thái</th><th scope="col">Quyền truy cập</th><th scope="col">Thời hạn</th><th scope="col">Thao tác</th></tr></thead>
            <tbody>
              {!loading && matches.slice((currentPage - 1) * 10, currentPage * 10).map((share) => <tr key={share.id}>
                <td><div className="share-document-cell"><span className="feature-icon"><AnimatedIcon name="document" size={18} /></span><div><a className="share-document-link" href={`${documentPath}/${share.document_id}`}><strong>{share.document_title}</strong></a>{share.document_code && <small className="share-actor-meta">{share.document_code}</small>}</div></div></td>
                {admin && <td>{share.shared_by ? <><strong>{share.shared_by.display_name}</strong><small className="share-actor-meta">{share.shared_by.email || share.shared_by.username}</small></> : "Tài khoản không còn tồn tại"}</td>}
                <td><span className={`share-state-badge share-state-${share.state.toLowerCase()}`}><AnimatedIcon name={stateIcons[share.state]} size={14} />{stateLabels[share.state]}</span></td>
                <td><span className="feature-inline"><AnimatedIcon name={share.allow_download ? "download" : "lock"} size={15} />{share.allow_download ? "Tải bản gốc" : "Khóa tải bản gốc"}</span><small className="feature-inline share-detail"><AnimatedIcon name={share.allow_audio ? "volume" : "mute"} size={15} />{share.allow_audio ? share.allow_audio_download ? "Nghe và tải âm thanh" : "Chỉ nghe âm thanh" : "Tắt âm thanh"}</small></td>
                <td><span>{share.expires_at ? <time dateTime={share.expires_at}>{date(share.expires_at)}</time> : "Không hết hạn"}</span><small className="share-detail">Tạo <time dateTime={share.created_at}>{date(share.created_at)}</time></small></td>
                <td className="share-management-actions-cell"><div className="share-management-actions">
                  {share.state === "ACTIVE" && share.short_code && <button className="btn-secondary share-copy-button" type="button" title="Sao chép liên kết" aria-label={`Sao chép liên kết: ${share.document_title}`} onClick={() => void copy(share)}><AnimatedIcon name="copy" size={18} /></button>}
                  {admin && share.state === "ACTIVE" && <DocumentShareDialog apiBase={apiBase} documentId={share.document_id} token={token} canCreatePublic
                    editShare={{ id: share.id, title: share.document_title, disabled: busyId === share.id, onSaved: settings => setShares(current => current.map(row => row.id === share.id ? { ...row, ...settings } : row)) }} />}
                  {admin && canRevokePublicShare(share.state) && <button className="danger-btn" type="button" disabled={busyId === share.id} onClick={() => void revoke(share)}><AnimatedIcon name="lock" size={15} />{busyId === share.id ? "Đang xử lý…" : "Ngừng chia sẻ"}</button>}
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {!loading && shares.length > 0 && !matches.length && <p>Không có liên kết phù hợp. Hãy đổi trạng thái hoặc từ khóa.</p>}
        {pages > 1 && <nav className="user-pagination" aria-label="Phân trang liên kết">
          <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button>
          <span>Trang {currentPage}/{pages}</span>
          <button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Sau</button>
        </nav>}
        {(loading || (!error && shares.length === 0)) && <p className="feature-empty" role="status"><span className="feature-icon"><ControlIcon name="link" /></span>{loading ? "Đang tải danh sách…" : admin ? "Chưa có liên kết chia sẻ trong hệ thống." : "Bạn chưa chia sẻ liên kết nào."}</p>}
      </div>
    </section>
  </Layout>;
}
