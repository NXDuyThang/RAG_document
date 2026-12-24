"use client";
import DocumentCodePreview from "./DocumentCodePreview";
import UploadFileField from "./UploadFileField";
import Link from "next/link";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "./WorkspaceFormDialog";
import { INITIAL_DOCUMENT_VERSION } from "@document-rag/contracts";
import AnimatedIcon from "./AnimatedIcon";
import DocumentReloadButton from "./DocumentReloadButton";
import DocumentProcessingStatus from "./DocumentProcessingStatus";
import { financeUploadDepartmentId, requestDocumentUpload } from "./documentUpload";
import { documentsChangedEvent, notifyDocumentsChanged } from "./documentEvents";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const statusOptions = [
  ["", "Tất cả"], ["PENDING_REVIEW", "Chờ duyệt"], ["REJECTED", "Đã từ chối"], ["WITHDRAWN", "Đã hủy gửi"],
  ["PENDING", "Đã duyệt, chờ xử lý"], ["PROCESSING", "Đang xử lý"], ["READY", "Sẵn sàng"], ["FAILED", "Xử lý thất bại"],
];
const emptyReviewFilters = { query: "", sender: "", department_id: "" };
interface Option { id: string; name: string; code: string }
interface Submission {
  id: string; title: string; document_code: string | null; description: string | null;
  category_id: string; department_id: string; access_level: string; created_by: string;
  original_file_name: string; status: string; updated_at: string; submitted_at: string;
  submitter_name?: string | null;
  review_reason: string | null; review_decision: string | null; version?: string | null;
  submission_history?: { action: string; at: string; reason?: string }[];
}

export default function DocumentSubmissions({ admin = false }: { admin?: boolean }) {
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const [rows, setRows] = useState<Submission[]>([]);
  const [categories, setCategories] = useState<Option[]>([]), [departments, setDepartments] = useState<Option[]>([]);
  const [currentAccount, setCurrentAccount] = useState<{ role: "ADMIN" | "USER"; department_id?: string | null }>();
  const [formDepartmentId, setFormDepartmentId] = useState<string | null>(null);
  const [page, setPage] = useState(1), [pages, setPages] = useState(0), [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [reviewFilters, setReviewFilters] = useState(emptyReviewFilters);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<{ text?: string; url?: string; error?: boolean }>();
  const currentLoad = useRef<AbortController>();
  const [statusFilter, setStatusFilter] = useState(admin ? "PENDING_REVIEW" : "");
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(false);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [editing, setEditing] = useState<Submission | null>(null), [reviewing, setReviewing] = useState<Submission | null>(null);
  const [validSubmission, setValidSubmission] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reviewDecision, setReviewDecision] = useState("APPROVED");
  const returnFocus = useRef<HTMLElement | null>(null);
  const dialogTitle = useId();
  const dialogOpen = uploadOpen || Boolean(editing || reviewing);

  const request = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`${apiBase}${path}`, { ...init, cache: "no-store", headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}` } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(response.status === 401 ? "Phiên đăng nhập hết hạn; hãy đăng nhập lại." : body.error?.message || "Không thể thực hiện thao tác. Hãy thử tải lại danh sách.");
    return body;
  }, [token]);
  const load = useCallback(async () => {
    currentLoad.current?.abort();
    const controller = new AbortController();
    currentLoad.current = controller;
    const params = new URLSearchParams({ page: String(page) });
    if (statusFilter) params.set("status", statusFilter);
    for (const [key, value] of Object.entries(reviewFilters)) if (value) params.set(key, value);
    setLoading(true);
    try {
      const body = await request("/document-submissions?" + params, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setRows(body.data); setTotal(body.meta.total); setPages(body.meta.total_pages); setCounts(body.meta.status_counts ?? {});
    } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [page, request, reviewFilters, statusFilter]);
  useEffect(() => { void load(); return () => currentLoad.current?.abort(); }, [load]);
  useEffect(() => {
    if (!previewing || !reviewing) return;
    const controller = new AbortController();
    let url: string | undefined;
    setPreview(undefined);
    void fetch(apiBase + "/document-submissions/" + reviewing.id + "/preview", { cache: "no-store", signal: controller.signal, headers: { authorization: "Bearer " + token } })
      .then(async response => {
        if (!response.ok) throw new Error();
        if (response.headers.get("content-type")?.startsWith("text/plain")) {
          const text = await response.text();
          if (!controller.signal.aborted) setPreview({ text });
        } else {
          const bytes = await response.blob();
          if (!controller.signal.aborted) { url = URL.createObjectURL(bytes); setPreview({ url }); }
        }
      }).catch(() => { if (!controller.signal.aborted) setPreview({ error: true }); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [previewing, reviewing, token]);
  useEffect(() => {
    if (busy || dialogOpen) return;
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener(documentsChangedEvent, refresh);
    return () => { window.clearInterval(timer); window.removeEventListener(documentsChangedEvent, refresh); };
  }, [busy, dialogOpen, load]);
  useEffect(() => { if (!admin && new URLSearchParams(window.location.search).get("upload") === "1") setUploadOpen(true); }, [admin]);
  useEffect(() => {
    void Promise.all([request("/categories?status=ACTIVE"), request("/departments?status=ACTIVE")]).then(([c, d]) => { setCategories(c.data); setDepartments(d.data); }).catch(e => setError(e.message));
  }, [request]);
  useEffect(() => {
    if (admin) return;
    let active = true;
    void request("/auth/me").then(body => {
      if (active) setCurrentAccount(body.data);
    }).catch(() => { if (active) setError("Không tải được phòng ban hiện tại. Bạn có thể chọn phòng ban khi gửi tài liệu."); });
    return () => { active = false; };
  }, [admin, request]);
  function openEditor(event: { currentTarget: HTMLElement }, row?: Submission, reviewMode = false, showPreview = false) {
    returnFocus.current = event.currentTarget; setError("");
    setFormDepartmentId(null); setPreview(undefined); setPreviewing(showPreview);
    setUploadOpen(!row); setEditing(row && !reviewMode ? row : null); setReviewing(reviewMode ? row ?? null : null); setReviewDecision("APPROVED");
  }
  function closeEditor() { if (!busy) { setValidSubmission(false); setUploadOpen(false); setEditing(null); setReviewing(null); setError(""); } }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    setBusy(true); setError(""); setMessage("");
    try {
      if (editing?.status === "REJECTED") {
        data.set("expected_updated_at", editing.updated_at);
        const file = data.get("file"); if (file instanceof File && !file.size) data.delete("file");
        setProgress(0);
        await requestDocumentUpload(`${apiBase}/document-submissions/${editing.id}/resubmit`, token, data, setProgress);
        setMessage("Đã gửi lại tài liệu để Admin kiểm duyệt. Lịch sử phản hồi được giữ lại.");
      } else if (editing) {
        await request(`/document-submissions/${editing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(data), expected_updated_at: editing.updated_at }) });
        setMessage("Đã cập nhật bản gửi.");
      } else {
        setProgress(0);
        await requestDocumentUpload(`${apiBase}/document-submissions`, token, data, setProgress);
        form.reset(); setMessage("Đã gửi tài liệu. Tài liệu chờ Admin duyệt và chưa xuất hiện trong tìm kiếm hoặc Hỏi đáp.");
      }
      notifyDocumentsChanged(); await load(); setValidSubmission(false); setUploadOpen(false); setEditing(null);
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
  const defaultDepartmentId = currentAccount?.role === "ADMIN"
    ? financeUploadDepartmentId(departments)
    : departments.find(department => department.id === currentAccount?.department_id)?.id ?? "";
  const selectedDepartmentId = formDepartmentId ?? (editing ? departments.find(department => department.id === editing.department_id)?.id ?? "" : defaultDepartmentId);
  const metadataForm = <form key={editing?.id ?? "new"} onChange={event => setValidSubmission(event.currentTarget.matches(":valid"))} onSubmit={save} className="submission-form" aria-label={editing ? "Sửa tài liệu đã gửi" : "Gửi tài liệu"}>
    <div className="submission-scroll" onFocusCapture={event => {
        const body = event.currentTarget, target = event.target;
        requestAnimationFrame(() => {
          const box = target.getBoundingClientRect(), area = body.getBoundingClientRect();
          if (box.bottom > area.bottom) body.scrollTop += box.bottom - area.bottom + 6;
          else if (box.top < area.top) body.scrollTop -= area.top - box.top + 6;
        });
      }}><fieldset disabled={busy}>
      <legend className="sr-only">Thông tin tài liệu</legend>
      {editing && <div className="submission-version-note"><span className="submission-version">{editing?.version ?? INITIAL_DOCUMENT_VERSION}</span><span>{editing?.status === "REJECTED" ? "Sửa thông tin hoặc thay tệp rồi gửi lại để Admin kiểm duyệt." : editing ? "Bạn đang chỉnh thông tin, tệp gốc được giữ nguyên." : ""}</span></div>}
      {editing?.status === "REJECTED" && <p className="submission-notice">Lý do từ chối: {editing.review_reason}</p>}
      <div className="submission-fields">
        {(!editing || editing.status === "REJECTED") && <label className="submission-file-field">{editing ? "Thay tệp (không bắt buộc)" : "Tệp tài liệu *"}<UploadFileField required={!editing} />{editing && <small>Để trống để giữ tệp {editing.original_file_name}.</small>}</label>}
        <label>Tên tài liệu *<input name="title" required pattern=".*\S.*" maxLength={300} defaultValue={editing?.title ?? ""} /></label>
        <DocumentCodePreview existingCode={editing?.document_code} departmentCode={departments.find(item => item.id === selectedDepartmentId)?.code} />
        <label>Danh mục *<select name="category_id" required defaultValue={editing?.category_id ?? ""}><option value="" disabled>Chọn danh mục</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Phòng ban phụ trách *<select name="department_id" required value={selectedDepartmentId} onChange={event => setFormDepartmentId(event.target.value)}><option value="" disabled>Chọn phòng ban</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Phạm vi đề xuất<select name="access_level" defaultValue={editing?.access_level ?? "DEPARTMENT"}><option value="DEPARTMENT">Theo phòng ban</option><option value="PUBLIC">Công khai</option><option value="RESTRICTED">Hạn chế — người gửi</option></select></label>
      </div>
      <label>Mô tả<textarea name="description" maxLength={2000} defaultValue={editing?.description ?? ""} /></label>
    </fieldset></div>
      <div className="submission-dialog-footer workspace-dialog-actions"><button type="button" className="submission-button" disabled={busy} onClick={closeEditor}>Hủy</button><button type="submit" className="submission-button is-primary" data-dialog-action="primary" disabled={busy || (!editing && !validSubmission) || !categories.length || !departments.length}>{busy ? "Đang gửi…" : editing?.status === "REJECTED" ? "Gửi lại để duyệt" : editing ? "Lưu thông tin" : "Gửi duyệt"}</button></div>
    {progress !== null && <div role="status"><progress max={100} value={progress} aria-label="Tiến độ tải tệp" /> {progress}% đã tải lên</div>}
  </form>;
  const statusSelect = <label className="submission-filter">Trạng thái bản gửi<select value={statusFilter} disabled={busy} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}><option value="">Tất cả trạng thái</option><option value="PENDING_REVIEW">Chờ duyệt</option><option value="REJECTED">Đã từ chối</option><option value="WITHDRAWN">Đã hủy gửi</option><option value="PENDING">Đã duyệt, chờ xử lý</option><option value="PROCESSING">Đang xử lý</option><option value="READY">Sẵn sàng</option><option value="FAILED">Xử lý thất bại</option></select></label>;
  const reloadButton = <DocumentReloadButton disabled={busy} loading={loading} onReload={async () => { setError(""); await load(); }} label="Làm mới" ariaLabel="Làm mới danh sách bản gửi" />;
  return <section className={`document-submissions${admin ? " admin-workspace-page admin-submissions" : ""}`}>
    {admin ? <header className="admin-page-intro">
      <div className="admin-page-title">
        <span className="admin-page-icon"><AnimatedIcon name="check" size={25} /></span>
        <div><h1>Duyệt tài liệu</h1><p>Kiểm tra tệp gốc và chọn phạm vi truy cập trước khi đưa tài liệu vào kho.</p></div>
      </div>
      <Link className="admin-page-button" href="/admin/documents"><AnimatedIcon name="arrow" direction="left" size={18} />Kho tài liệu</Link>
    </header> : <>
      <header className="submission-header"><div><h1>Tài liệu đã gửi</h1></div><button type="button" className="submission-button is-primary" disabled={busy} aria-haspopup="dialog" onClick={event => openEditor(event)}><AnimatedIcon name="upload" size={18} />Gửi tài liệu mới</button></header>

    </>}
    {!dialogOpen && error && <p role="alert" className="submission-notice is-error">{error}</p>}{message && <p role="status" className="submission-notice">{message}</p>}
    {dialogOpen && <WorkspaceFormDialog dialogClassName="submission-dialog" titleId={dialogTitle} busy={busy} onClose={closeEditor} returnFocus={returnFocus}>
      <WorkspaceDialogHeader titleId={dialogTitle} busy={busy} onClose={closeEditor} closeLabel="Đóng hộp thoại tài liệu">
        {reviewing ? "Duyệt tài liệu" : editing?.status === "REJECTED" ? "Sửa và gửi lại tài liệu" : editing ? "Sửa thông tin bản gửi" : "Gửi tài liệu mới"}{!editing && !reviewing && <span className="submission-version"> {INITIAL_DOCUMENT_VERSION}</span>}
      </WorkspaceDialogHeader>
      {error && <p role="alert" className="submission-notice is-error">{error}</p>}
      {reviewing ? <form className="submission-form" onSubmit={review} aria-label="Duyệt bản gửi"><div className="submission-scroll" onFocusCapture={event => {
        const body = event.currentTarget, target = event.target;
        requestAnimationFrame(() => {
          const box = target.getBoundingClientRect(), area = body.getBoundingClientRect();
          if (box.bottom > area.bottom) body.scrollTop += box.bottom - area.bottom + 6;
          else if (box.top < area.top) body.scrollTop -= area.top - box.top + 6;
        });
      }}><fieldset disabled={busy}>
        <legend className="sr-only">Quyết định duyệt</legend>
        <div className="submission-review-summary"><span className="submission-version">{reviewing.version ?? INITIAL_DOCUMENT_VERSION}</span><h3>{reviewing.title}</h3><p>{departments.find(d => d.id === reviewing.department_id)?.name ?? "Phòng ban chưa xác định"} · {reviewing.original_file_name}</p><button type="button" className="submission-button" onClick={() => void download(reviewing)}><AnimatedIcon name="download" size={18} />Tải tệp gốc để kiểm tra</button></div>
        <button type="button" className="submission-button" aria-expanded={previewing} onClick={() => setPreviewing(value => !value)}>Xem trước bản gửi</button>
        {previewing && <div className="submission-preview">
          {!preview && <p role="status">Đang chuẩn bị bản xem trước…</p>}
          {preview?.error && <p role="alert">Chưa xem trước được. Bạn có thể tải tệp gốc để kiểm tra.</p>}
          {preview?.url && <iframe src={preview.url} title={"Xem trước " + reviewing.title} />}
          {preview?.text !== undefined && <pre>{preview.text}</pre>}
        </div>}
        <div className="submission-fields">
        <label>Quyết định<select name="decision" value={reviewDecision} onChange={event => setReviewDecision(event.target.value)}><option value="APPROVED">Duyệt và xử lý</option><option value="REJECTED">Từ chối</option></select></label>
        <label>Phạm vi sau khi duyệt<select name="access_level" defaultValue={reviewing.access_level}><option value="DEPARTMENT">Theo phòng ban</option><option value="PUBLIC">Công khai</option><option value="RESTRICTED">Hạn chế — người gửi</option></select></label></div>
        <label>{reviewDecision === "REJECTED" ? "Lý do từ chối (bắt buộc)" : "Ghi chú cho người gửi"}<textarea name="reason" required={reviewDecision === "REJECTED"} maxLength={2000} placeholder={reviewDecision === "REJECTED" ? "Nêu nội dung cần bổ sung hoặc điều chỉnh…" : "Thêm ghi chú nếu cần…"} /></label>
      </fieldset></div>
      <div className="submission-dialog-footer workspace-dialog-actions"><button type="button" className="submission-button" disabled={busy} onClick={closeEditor}>Hủy</button><button type="submit" disabled={busy} data-dialog-action={reviewDecision === "REJECTED" ? "danger" : "primary"} className={`submission-button ${reviewDecision === "REJECTED" ? "is-danger" : "is-primary"}`}>{busy ? "Đang lưu…" : "Xác nhận quyết định"}</button></div>
      </form> : metadataForm}
    </WorkspaceFormDialog>}
    <div className="submission-list-heading">
      {admin ? <h2>Danh sách bản gửi <span className="admin-count" aria-live="polite">{loading ? "—" : total.toLocaleString("vi-VN")}</span></h2> : <h3>Các bản gửi của bạn<span>{loading ? "—" : total}</span></h3>}
      <div className="submission-list-controls">{!admin && statusSelect}{reloadButton}{!admin && <details className="submission-help" onKeyDown={event => { if (event.key === "Escape" && event.currentTarget.open) { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}><summary>Quy trình gửi tài liệu</summary><div className="submission-process" aria-label="Quy trình gửi tài liệu"><span><b>1</b>Gửi tài liệu</span><span><b>2</b>Admin kiểm duyệt</span><span><b>3</b>Xử lý và tra cứu</span></div></details>}</div>
    </div>
    {admin && <>
      <form className="share-filters submission-queue-filters" onSubmit={event => {
        event.preventDefault(); const data = new FormData(event.currentTarget);
        setPage(1); setError(""); setReviewFilters({ query: String(data.get("query")), sender: String(data.get("sender")), department_id: String(data.get("department_id")) });
      }} onReset={() => { setPage(1); setError(""); setReviewFilters(emptyReviewFilters); }}>
        <label>Mã hoặc tên tài liệu<input type="search" name="query" maxLength={200} /></label>
        <label>Người gửi<input type="search" name="sender" maxLength={200} placeholder="Tên hoặc tài khoản" /></label>
        <label>Phòng ban<select name="department_id"><option value="">Tất cả</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button type="submit" className="submission-button">Lọc</button>
        <button type="reset" className="submission-button">Xóa lọc</button>
      </form>
      <div className="submission-queue-tabs" role="group" aria-label="Lọc theo trạng thái">{statusOptions.map(([value, label]) =>
        <button key={value} type="button" className="submission-button" aria-pressed={statusFilter === value} onClick={() => { setStatusFilter(value!); setPage(1); setError(""); }}>{label} <span>({counts[value || "ALL"] ?? 0})</span></button>
      )}</div>
    </>}
    {loading && <p role="status">Đang tải danh sách…</p>}
    {!loading && rows.length === 0 && !error && <div className="submission-empty">{admin && <AnimatedIcon name="folder" size={28} />}<h3>{statusFilter ? "Không có bản gửi ở trạng thái này" : "Chưa có tài liệu gửi duyệt"}</h3><p>{admin ? statusFilter ? "Chọn trạng thái khác để xem các bản gửi còn lại." : "Tài liệu người dùng gửi sẽ xuất hiện tại đây." : "Chọn Gửi tài liệu mới để đóng góp tài liệu vào kho nội bộ."}</p></div>}
    {rows.length > 0 && <div className="submission-table" role="region" aria-label="Danh sách tài liệu gửi duyệt" tabIndex={0}>
      <table role="table"><thead role="rowgroup"><tr role="row"><th scope="col">Tài liệu</th><th scope="col">Phân loại</th><th scope="col">Trạng thái</th><th scope="col">Phản hồi</th><th scope="col">Thao tác</th></tr></thead><tbody role="rowgroup">
      {rows.map(row => <tr role="row" key={row.id}>
        <td role="cell"><div className="submission-title-line"><strong>{row.title}</strong><span className="submission-version">{row.version ?? INITIAL_DOCUMENT_VERSION}</span></div><small className="submission-code">{row.document_code || "Chưa có mã"} · {row.original_file_name}</small>{admin && <small className="submission-code">{row.submitter_name || "Người gửi chưa xác định"} · <time dateTime={row.submitted_at}>{new Date(row.submitted_at).toLocaleString("vi-VN")}</time></small>}</td>
        <td role="cell"><span>{categories.find(c => c.id === row.category_id)?.name ?? "Chưa rõ danh mục"}</span><small className="submission-code">{departments.find(d => d.id === row.department_id)?.name ?? "Chưa rõ phòng ban"}</small></td>
        <td role="cell"><DocumentProcessingStatus status={row.status} /></td>
        <td role="cell" className="submission-review-note">{admin && <span className="submission-mobile-label" aria-hidden="true">Phản hồi</span>}{row.review_reason && row.review_reason.length > 52 ? <details><summary>{row.review_reason.slice(0,39)}… Xem đầy đủ</summary>{row.review_reason}</details> : row.review_reason || (row.review_decision === "APPROVED" ? "Đã duyệt" : "Chưa có phản hồi")}</td>
        <td role="cell"><div className="submission-row-actions">
        {row.status === "READY" && <a className={admin ? "submission-button" : "submission-button is-primary"} href={`${admin ? "/admin" : ""}/documents/${row.id}`}>Mở tài liệu</a>}
        {admin && row.status === "PENDING_REVIEW" && <button type="button" className="submission-button" disabled={busy} onClick={event => openEditor(event, row, true, true)}>Xem trước</button>}
        {admin && row.status === "PENDING_REVIEW" && <button type="button" className="submission-button is-primary" disabled={busy} onClick={event => openEditor(event, row, true)}><AnimatedIcon name="check" size={18} />Duyệt / Từ chối</button>}
        <button type="button" className="submission-button" disabled={busy} onClick={() => void download(row)}
          title="Tải tệp gốc" aria-label={"Tải tệp gốc · " + row.title}><AnimatedIcon name="download" size={18} />{admin && "Tải tệp gốc"}</button>
        {row.status === "REJECTED" && !admin && <button type="button" className="submission-button is-primary" disabled={busy} onClick={event => openEditor(event, row)}><AnimatedIcon name="replay" size={18} />Sửa và gửi lại</button>}
        {Boolean(row.submission_history?.length) && <details className="submission-review-history"><summary title="Lịch sử kiểm duyệt" aria-label={"Lịch sử kiểm duyệt · " + row.title}>
          {admin ? "Lịch sử kiểm duyệt" : <AnimatedIcon name="replay" size={18} />}
        </summary><ol>{row.submission_history!.map((entry,index)=><li key={index}><time dateTime={entry.at}>{new Date(entry.at).toLocaleString("vi-VN")}</time> · {({ APPROVED:"Đã duyệt",REJECTED:"Từ chối",WITHDRAWN:"Hủy gửi",RESUBMITTED:"Gửi lại" } as Record<string,string>)[entry.action] ?? entry.action}{entry.reason && <p>{entry.reason}</p>}</li>)}</ol></details>}
        {row.status === "PENDING_REVIEW" && <><button type="button" className="submission-button" disabled={busy} onClick={event => openEditor(event, row)}>Sửa thông tin</button>{!admin && <button type="button" className="submission-button is-danger-quiet" disabled={busy} onClick={() => void withdraw(row)}>Hủy gửi</button>}</>}
      </div></td></tr>)}
    </tbody></table></div>}
    <nav className="submission-pagination" aria-label="Phân trang tài liệu gửi"><span>{loading ? "—" : `${total} bản gửi · Trang ${page}/${Math.max(1, pages)}`}</span><div><button className="submission-button" disabled={busy || loading || page <= 1} onClick={() => setPage(p => p - 1)}>Trước</button><button className="submission-button" disabled={busy || loading || page >= pages} onClick={() => setPage(p => p + 1)}>Sau</button></div></nav>
  </section>;
}
