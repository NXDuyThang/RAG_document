"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AccessBadge from "./AccessBadge";
import { documentsChangedEvent, notifyDocumentsChanged } from "./documentEvents";

const labels = { bookmarks: "Tài liệu đã lưu", following: "Đang theo dõi" };
type View = keyof typeof labels;
interface LibraryItem { id: string; title: string; document_code: string | null; access_level: string }
interface LibraryResult { data: LibraryItem[]; meta: { total: number; total_pages: number } }

export default function ProfileDocuments({ apiBase, admin }: { apiBase: string; admin: boolean }) {
  const [view, setView] = useState<View>();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<LibraryResult>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState("");
  useEffect(() => {
    if (!view) return;
    const controller = new AbortController();
    setResult(undefined); setError("");
    const params = new URLSearchParams({ personal_view: view, page: String(page), limit: "10", query, search_by: "title_or_code" });
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener(documentsChangedEvent, refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(apiBase + "/documents?" + params, { cache: "no-store", signal: controller.signal, headers: { authorization: "Bearer " + sessionStorage.getItem("access_token") } });
        if (!response.ok) throw new Error();
        const body: LibraryResult = await response.json();
        if (controller.signal.aborted) return;
        if (page > Math.max(1, body.meta.total_pages)) setPage(Math.max(1, body.meta.total_pages));
        else setResult(body);
      } catch { if (!controller.signal.aborted) setError("Chưa tải được danh sách tài liệu."); }
    }, query ? 200 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); window.removeEventListener(documentsChangedEvent, refresh); window.removeEventListener("focus", refresh); };
  }, [apiBase, page, query, revision, view]);

  async function remove(item: LibraryItem) {
    if (removing || !view) return;
    setRemoving(item.id); setError("");
    try {
      const bookmark = view === "bookmarks";
      const response = await fetch(apiBase + "/documents/" + item.id + (bookmark ? "/bookmark" : "/follow"), {
        method: bookmark ? "DELETE" : "PUT",
        headers: { authorization: "Bearer " + sessionStorage.getItem("access_token"), "content-type": "application/json" },
        ...(bookmark ? {} : { body: JSON.stringify({ following: false }) }),
      });
      if (!response.ok && response.status !== 404) throw new Error();
      notifyDocumentsChanged();
    } catch { setError("Chưa cập nhật được tài liệu. Hãy thử lại."); }
    finally { setRemoving(""); }
  }

  const action = view === "bookmarks" ? "Bỏ lưu" : "Bỏ theo dõi";
  return <section className="account-profile-card profile-documents" aria-label="Danh sách tài liệu cá nhân">
    <div className="share-filters" role="group" aria-label="Chọn danh sách tài liệu">
      {(Object.keys(labels) as View[]).map(key => <button key={key} type="button" className="btn-secondary" aria-pressed={key === view} onClick={() => { setView(key === view ? undefined : key); setQuery(""); setPage(1); }}>{labels[key]}</button>)}
    </div>
    {view && <div className="internal-library">
      <label>Tìm theo tên hoặc mã<input type="search" value={query} maxLength={200} onChange={event => { setQuery(event.target.value); setPage(1); }} /></label>
      {error && <p role="alert">{error} <button type="button" onClick={() => setRevision(value => value + 1)}>Tải lại</button></p>}
      {!result && !error && <p role="status">Đang tải tài liệu…</p>}
      {result && <p role="status">{result.meta.total} tài liệu</p>}
      {result && !result.data.length && <p>{query ? "Không có tài liệu khớp tìm kiếm." : "Danh sách đang trống."} <Link href={admin ? "/admin/documents" : "/documents"}>Mở kho tài liệu</Link></p>}
      {result && result.data.length > 0 && <ul>{result.data.map(item => <li key={item.id}>
        <div><Link href={(admin ? "/admin" : "") + "/documents/" + item.id}>{item.title}</Link><small>{item.document_code}</small></div>
        <AccessBadge level={item.access_level} />
        <button type="button" className="btn-secondary" disabled={Boolean(removing)} aria-label={action + " · " + item.title} onClick={() => void remove(item)}>{action}</button>
      </li>)}</ul>}
      {result && result.meta.total_pages > 1 && <nav className="user-pagination" aria-label="Phân trang danh sách cá nhân">
        <span>Trang {page}/{result.meta.total_pages}</span><div><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
        <button type="button" disabled={page >= result.meta.total_pages} onClick={() => setPage(page + 1)}>Sau</button></div>
      </nav>}
    </div>}
  </section>;
}
