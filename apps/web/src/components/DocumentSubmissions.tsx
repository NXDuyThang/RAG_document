"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { INITIAL_DOCUMENT_VERSION } from "@document-rag/contracts";
import AnimatedIcon from "./AnimatedIcon";
import DocumentProcessingStatus from "./DocumentProcessingStatus";
import { requestDocumentUpload } from "./documentUpload";
import { notifyDocumentsChanged } from "./documentEvents";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Option { id: string; name: string }
interface Submission {
  id: string; title: string; document_code: string | null; description: string | null;
  category_id: string; department_id: string; access_level: string; created_by: string;
  original_file_name: string; status: string; updated_at: string; submitted_at: string;
  review_reason: string | null; review_decision: string | null; version?: string | null;
}

export default function DocumentSubmissions({ admin = false }: { admin?: boolean }) {
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const [rows, setRows] = useState<Submission[]>([]);
  const [categories, setCategories] = useState<Option[]>([]), [departments, setDepartments] = useState<Option[]>([]);
  const [page, setPage] = useState(1), [pages, setPages] = useState(0), [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState(admin ? "PENDING_REVIEW" : "");
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [editing, setEditing] = useState<Submission | null>(null), [reviewing, setReviewing] = useState<Submission | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reviewDecision, setReviewDecision] = useState("APPROVED");
  const dialog = useRef<HTMLDialogElement>(null), returnFocus = useRef<HTMLElement | null>(null);
  const dialogTitle = useId();
  const dialogOpen = uploadOpen || Boolean(editing || reviewing);

  const request = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`${apiBase}${path}`, { ...init, cache: "no-store", headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}` } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(response.status === 401 ? "Phiên đăng nhập hết hạn; hãy đăng nhập lại." : body.error?.message || "Không thể thực hiện thao tác. Hãy thử tải lại danh sách.");
    return body;
  }, [token]);
  const load = useCallback(async () => {
    setLoading(true);
    try { const body = await request(`/document-submissions?page=${page}${statusFilter ? `&status=${statusFilter}` : ""}`); setRows(body.data); setTotal(body.meta.total); setPages(body.meta.total_pages); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [page, request, statusFilter]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void Promise.all([request("/categories?status=ACTIVE"), request("/departments?status=ACTIVE")]).then(([c, d]) => { setCategories(c.data); setDepartments(d.data); }).catch(e => setError(e.message));
  }, [request]);
  useEffect(() => {
    if (!dialogOpen || !dialog.current) return;
    const modal = dialog.current;
    const focus = returnFocus.current;
    modal.showModal();
    const overflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { if (modal.open) modal.close(); document.body.style.overflow = overflow; focus?.focus(); };
  }, [dialogOpen]);
  function openEditor(event: { currentTarget: HTMLElement }, row?: Submission, reviewMode = false) {
    returnFocus.current = event.currentTarget; setError("");
    setUploadOpen(!row); setEditing(row && !reviewMode ? row : null); setReviewing(reviewMode ? row ?? null : null); setReviewDecision("APPROVED");
  }
  function closeEditor() { if (!busy) { setUploadOpen(false); setEditing(null); setReviewing(null); setError(""); } }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    setBusy(true); setError(""); setMessage("");
    try {
      if (editing) {
        await request(`/document-submissions/${editing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(data), expected_updated_at: editing.updated_at }) });
        setMessage("Đã cập nhật bản gửi.");
      } else {
        setProgress(0);
        await requestDocumentUpload(`${apiBase}/document-submissions`, token, data, setProgress);
        form.reset(); setMessage("Đã gửi tài liệu. Tài liệu chờ Admin duyệt và chưa xuất hiện trong tìm kiếm hoặc Hỏi đáp.");
      }
      await load(); setUploadOpen(false); setEditing(null);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); setProgress(null); }
  }
  async function download(row: Submission) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`${apiBase}/document-submissions/${row.id}/download`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Không tải được tệp. Kiểm tra quyền hoặc tải lại danh sách.");
      const url = URL.createObjectURL(await response.blob()), anchor = document.createElement("a");
      anchor.href = url; anchor.download = row.original_file_name; anchor.click(); URL.revokeObjectURL(url);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function withdraw(row: Submission) {
    setBusy(true); setError(""); setMessage("");
    try { await request(`/document-submissions/${row.id}/withdraw`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expected_updated_at: row.updated_at }) }); setMessage("Đã hủy gửi tài liệu."); if (editing?.id === row.id) setEditing(null); await load(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!reviewing) return;
    const data = new FormData(event.currentTarget), decision = String(data.get("decision")), access = String(data.get("access_level"));
    setBusy(true); setError(""); setMessage("");
    try {
      await request(`/document-submissions/${reviewing.id}/review`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expected_updated_at: reviewing.updated_at, decision, reason: data.get("reason"), access_level: access, allowed_department_ids: [], allowed_user_ids: access === "RESTRICTED" ? [reviewing.created_by] : [] }) });
      setMessage(decision === "APPROVED" ? "Đã duyệt. Hệ thống bắt đầu xử lý; tài liệu chỉ tham gia tìm kiếm và Hỏi đáp khi sẵn sàng." : "Đã từ chối; người gửi có thể xem lý do."); notifyDocumentsChanged(); await load(); setReviewing(null);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const metadataForm = <form key={editing?.id ?? "new"} onSubmit={save} className="submission-form" aria-label={editing ? "Sửa tài liệu đã gửi" : "Gửi tài liệu"}>
    <fieldset disabled={busy}>
      <legend className="sr-only">Thông tin tài liệu</legend>
      <div className="submission-version-note"><span className="submission-version">{editing?.version ?? INITIAL_DOCUMENT_VERSION}</span><span>{editing ? "Bạn đang chỉnh thông tin, tệp gốc được giữ nguyên." : "Bản đầu tiên được lưu tự động là v1."}</span></div>
      <div className="submission-fields">
        <label>Tên tài liệu<input name="title" required maxLength={300} defaultValue={editing?.title ?? ""} /></label>
        <label>Mã tài liệu<input name="document_code" maxLength={100} defaultValue={editing?.document_code ?? ""} /></label>
        <label>Danh mục<select name="category_id" required defaultValue={editing?.category_id ?? ""}><option value="" disabled>Chọn danh mục</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Phòng ban phụ trách<select name="department_id" required defaultValue={editing?.department_id ?? ""}><option value="" disabled>Chọn phòng ban</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Phạm vi đề xuất<select name="access_level" defaultValue={editing?.access_level ?? "DEPARTMENT"}><option value="DEPARTMENT">Theo phòng ban</option><option value="PUBLIC">Công khai</option><option value="RESTRICTED">Hạn chế — người gửi</option></select></label>
        {!editing && <label className="submission-file-field">Tệp tài liệu<input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.md" required /><small>PDF, Word, Excel hoặc TXT/MD mã hóa UTF-8. Hệ thống kiểm tra định dạng và dung lượng khi gửi.</small></label>}
      </div>
      <label>Mô tả<textarea name="description" maxLength={2000} defaultValue={editing?.description ?? ""} /></label>
      <div className="submission-dialog-footer"><button type="button" className="submission-button" onClick={closeEditor}>Hủy</button><button className="submission-button is-primary" disabled={busy || !categories.length || !departments.length}>{busy ? "Đang gửi…" : editing ? "Lưu thông tin" : "Gửi duyệt"}</button></div>
    </fieldset>
    {progress !== null && <div role="status"><progress max={100} value={progress} aria-label="Tiến độ tải tệp" /> {progress}% đã tải lên</div>}
  </form>;
  return <section className="document-submissions">
    <header className="submission-header"><div><a className="submission-back" href={admin ? "/admin/documents" : "/documents"}>← Kho tài liệu</a><h2>{admin ? "Kiểm duyệt tài liệu" : "Tài liệu đã gửi"}</h2><p>{admin ? "Kiểm tra bản gốc và chọn phạm vi truy cập trước khi đưa tài liệu vào kho." : "Theo dõi các tài liệu bạn đóng góp. Bản gửi chỉ bạn và Admin xem được cho đến khi được duyệt."}</p></div>{!admin && <button type="button" className="submission-button is-primary" disabled={busy} aria-haspopup="dialog" onClick={event => openEditor(event)}><AnimatedIcon name="upload" size={18} />Gửi tài liệu mới</button>}</header>
    <div className="submission-process" aria-label="Quy trình gửi tài liệu"><span><b>1</b>Gửi tài liệu</span><span><b>2</b>Admin kiểm duyệt</span><span><b>3</b>Xử lý và tra cứu</span></div>
    {!dialogOpen && error && <p role="alert" className="submission-notice is-error">{error}</p>}{message && <p role="status" className="submission-notice">{message}</p>}
    {dialogOpen && <dialog ref={dialog} className="submission-dialog" aria-labelledby={dialogTitle} onCancel={event => { event.preventDefault(); closeEditor(); }}>
      <div className="submission-dialog-heading"><div><span className="submission-eyebrow">{reviewing ? "Kiểm duyệt" : editing ? "Bản gửi của bạn" : "Đóng góp tài liệu"}</span><h2 id={dialogTitle}>{reviewing ? "Duyệt tài liệu" : editing ? "Sửa thông tin bản gửi" : "Gửi tài liệu mới"}</h2></div><button type="button" className="submission-button" aria-label="Đóng hộp thoại tài liệu" disabled={busy} onClick={closeEditor}>Đóng</button></div>
      {error && <p role="alert" className="submission-notice is-error">{error}</p>}
      {reviewing ? <form className="submission-form" onSubmit={review} aria-label="Duyệt bản gửi"><fieldset disabled={busy}>
        <legend className="sr-only">Quyết định duyệt</legend>
        <div className="submission-review-summary"><span className="submission-version">{reviewing.version ?? INITIAL_DOCUMENT_VERSION}</span><h3>{reviewing.title}</h3><p>{departments.find(d => d.id === reviewing.department_id)?.name ?? "Phòng ban chưa xác định"} · {reviewing.original_file_name}</p><button type="button" className="submission-button" onClick={() => void download(reviewing)}>Tải tệp gốc để kiểm tra</button></div>
        <div className="submission-fields"><label>Quyết định<select name="decision" value={reviewDecision} onChange={event => setReviewDecision(event.target.value)}><option value="APPROVED">Duyệt và xử lý</option><option value="REJECTED">Từ chối</option></select></label>
        <label>Phạm vi sau khi duyệt<select name="access_level" defaultValue={reviewing.access_level}><option value="DEPARTMENT">Theo phòng ban</option><option value="PUBLIC">Công khai</option><option value="RESTRICTED">Hạn chế — người gửi</option></select></label></div>
        <label>{reviewDecision === "REJECTED" ? "Lý do từ chối (bắt buộc)" : "Ghi chú cho người gửi"}<textarea name="reason" required={reviewDecision === "REJECTED"} maxLength={2000} placeholder={reviewDecision === "REJECTED" ? "Nêu nội dung cần bổ sung hoặc điều chỉnh…" : "Thêm ghi chú nếu cần…"} /></label>
        <div className="submission-dialog-footer"><button type="button" className="submission-button" onClick={closeEditor}>Hủy</button><button className={`submission-button ${reviewDecision === "REJECTED" ? "is-danger" : "is-primary"}`}>{busy ? "Đang lưu…" : "Xác nhận quyết định"}</button></div>
      </fieldset></form> : metadataForm}
    </dialog>}
    <div className="submission-list-heading"><h3>{admin ? "Danh sách bản gửi" : "Các bản gửi của bạn"}<span>{total}</span></h3><button type="button" className="submission-button" disabled={busy || loading} onClick={() => { setError(""); void load(); }}>Tải lại danh sách</button></div>
    <label className="submission-filter">Trạng thái bản gửi<select value={statusFilter} disabled={busy} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}><option value="">Tất cả trạng thái</option><option value="PENDING_REVIEW">Chờ duyệt</option><option value="REJECTED">Đã từ chối</option><option value="WITHDRAWN">Đã hủy gửi</option><option value="PENDING">Đã duyệt, chờ xử lý</option><option value="PROCESSING">Đang xử lý</option><option value="READY">Sẵn sàng</option><option value="FAILED">Xử lý thất bại</option></select></label>
    {loading && <p role="status">Đang tải danh sách…</p>}
    {!loading && rows.length === 0 && <div className="submission-empty"><h3>{statusFilter ? "Không có bản gửi ở trạng thái này" : "Chưa có tài liệu gửi duyệt"}</h3><p>{admin ? "Các tài liệu người dùng gửi sẽ được hiển thị tại đây." : "Chọn Gửi tài liệu mới để đóng góp tài liệu vào kho nội bộ."}</p></div>}
    {rows.length > 0 && <div className="submission-table" role="region" aria-label="Danh sách tài liệu gửi duyệt" tabIndex={0}><table><thead><tr><th>Tài liệu</th><th>Phân loại</th><th>Trạng thái</th><th>Phản hồi</th><th>Thao tác</th></tr></thead><tbody>
      {rows.map(row => <tr key={row.id}><td><div className="submission-title-line"><strong>{row.title}</strong><span className="submission-version">{row.version ?? INITIAL_DOCUMENT_VERSION}</span></div><small className="submission-code">{row.document_code || "Chưa có mã"} · {row.original_file_name}</small></td><td><span>{categories.find(c => c.id === row.category_id)?.name ?? "Chưa rõ danh mục"}</span><small className="submission-code">{departments.find(d => d.id === row.department_id)?.name ?? "Chưa rõ phòng ban"}</small></td><td><DocumentProcessingStatus status={row.status} /></td><td className="submission-review-note">{row.review_reason || (row.review_decision === "APPROVED" ? "Đã duyệt" : "Chưa có phản hồi")}</td><td><div className="submission-row-actions">
        <button type="button" className="submission-button" disabled={busy} onClick={() => void download(row)}>Tải tệp gốc</button>
        {row.status === "PENDING_REVIEW" && <><button type="button" className="submission-button" disabled={busy} onClick={event => openEditor(event, row)}>Sửa thông tin</button>{admin ? <button type="button" className="submission-button is-primary" disabled={busy} onClick={event => openEditor(event, row, true)}>Duyệt / Từ chối</button> : <button type="button" className="submission-button is-danger-quiet" disabled={busy} onClick={() => void withdraw(row)}>Hủy gửi</button>}</>}
        {row.status === "READY" && <a className="submission-button" href={`${admin ? "/admin" : ""}/documents/${row.id}`}>Mở tài liệu</a>}
      </div></td></tr>)}
    </tbody></table></div>}
    <nav className="submission-pagination" aria-label="Phân trang tài liệu gửi"><span>{total} bản gửi · Trang {page} / {Math.max(1, pages)}</span><div><button className="submission-button" disabled={busy || loading || page <= 1} onClick={() => setPage(p => p - 1)}>Trước</button><button className="submission-button" disabled={busy || loading || page >= pages} onClick={() => setPage(p => p + 1)}>Sau</button></div></nav>
  </section>;
}
