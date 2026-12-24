"use client";
import { VersionComparison } from "./DocumentWorkflows";
import { ControlIcon } from "./ControlIcon";
import AnimatedIcon from "./AnimatedIcon";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { DocumentFileVersionDto } from "@document-rag/contracts";
import { requestDocumentUpload } from "./documentUpload";
import { notifyDocumentsChanged } from "./documentEvents";
import UploadFileField from "./UploadFileField";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "./WorkspaceFormDialog";

interface Props {
  document: { id: string; version: string | null; updated_at: string; status: string };
  apiBase: string; token: string; disabled?: boolean; onUploaded?: () => Promise<void>;
}
export default function DocumentFileVersions({ document: current, apiBase, token, disabled, onUploaded }: Props) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<DocumentFileVersionDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<number | null>(null);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const titleId = useId(); const hintId = useId();
  const readOnly = !onUploaded;
  const canUpload = ["READY", "FAILED"].includes(current.status);

  const loadHistory = readOnly || open;
  useEffect(() => {
    if (!loadHistory) return;
    const controller = new AbortController(); setLoading(true); setVersions([]);
    void fetch(`${apiBase}/documents/${current.id}/versions`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(response.status === 401 ? "Phiên đăng nhập đã hết hạn." : "Không thể tải lịch sử phiên bản."); return response.json(); })
      .then((body: { data: DocumentFileVersionDto[] }) => { if (!controller.signal.aborted) setVersions(body.data); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Không thể tải lịch sử."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [loadHistory, apiBase, current.id, current.updated_at, token]);

  function close() { if (!submitting.current && downloading === null) setOpen(false); }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!onUploaded || submitting.current) return;
    const form = event.currentTarget; if (!form.reportValidity()) return;
    submitting.current = true; setProgress(0); setError("");
    const data = new FormData(form); data.set("expected_updated_at", expectedUpdatedAt);
    try {
      await requestDocumentUpload(`${apiBase}/documents/${current.id}/versions`, token, data, setProgress);
      notifyDocumentsChanged(); setOpen(false); await onUploaded();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không thể tải phiên bản mới."); }
    finally { submitting.current = false; setProgress(null); }
  }
  async function download(version: DocumentFileVersionDto) {
    if (downloading !== null) return;
    setDownloading(version.revision); setError("");
    try {
      const response = await fetch(`${apiBase}/documents/${current.id}/versions/${version.revision}/download`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!response.ok) throw new Error("Không thể tải tệp phiên bản này.");
      const url = URL.createObjectURL(await response.blob()); const anchor = window.document.createElement("a");
      anchor.href = url; anchor.download = version.original_file_name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Tải tệp thất bại."); }
    finally { setDownloading(null); }
  }

  if (readOnly && versions.length < 2) return null;

  return <>
    <button ref={opener} type="button" className="doc-secondary" title={readOnly ? "So sánh phiên bản" : "Phiên bản tài liệu"} aria-label={readOnly ? "So sánh phiên bản" : "Phiên bản tài liệu"} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={() => { setError(""); setExpectedUpdatedAt(current.updated_at); setOpen(true); }}><ControlIcon name="versions"/>{readOnly ? "So sánh phiên bản" : "Phiên bản"}</button>
    {open && <WorkspaceFormDialog dialogClassName={readOnly ? "document-version-dialog is-read-only" : "document-version-dialog"} titleId={titleId} descriptionId={hintId} returnFocus={opener} busy={progress !== null || downloading !== null} onClose={close}>
      <WorkspaceDialogHeader titleId={titleId} busy={progress !== null || downloading !== null} closeLabel="Đóng lịch sử phiên bản" onClose={close}>Phiên bản tài liệu</WorkspaceDialogHeader>
      <p id={hintId}>{readOnly ? "Chọn hai phiên bản bạn có quyền đọc." : "Tải tệp mới cho cùng tài liệu. Mã, quyền truy cập và liên kết được giữ nguyên; bản cũ vẫn có thể tải lại tại đây."}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!readOnly && <details className="doc-upload" open={progress !== null || Boolean(error)}>
        <summary><AnimatedIcon name="upload" size={18}/>Tải phiên bản mới</summary>
        {!canUpload && <p role="status">Tài liệu đang được xử lý. Bạn có thể tải phiên bản mới sau khi xử lý kết thúc.</p>}
        <form onSubmit={(event) => void upload(event)} aria-busy={progress !== null}>
          <fieldset disabled={!canUpload || progress !== null || downloading !== null}>
            <label>Tên phiên bản mới<input name="version" type="text" required maxLength={50} placeholder="Ví dụ: v2 hoặc Tháng 12/2026" autoComplete="off" /></label>
            <label>Tệp thay thế<UploadFileField required /></label>
            <p className="document-version-note">Tệp mới cần có nội dung khác bản hiện tại. Sau khi tải, tài liệu sẽ được phân tích lại; hỏi đáp chỉ hoạt động khi bản mới sẵn sàng.</p>
            <div className="workspace-dialog-actions"><button type="submit" className="btn-action" data-dialog-action="primary">Tải lên phiên bản mới</button></div>
          </fieldset>
          {progress !== null && <div role="status"><p>{progress < 100 ? `Đang tải tệp: ${progress}%` : "Đã gửi tệp, đang lưu phiên bản…"}</p><progress max={100} value={progress} aria-label="Tiến độ tải phiên bản mới" /></div>}
        </form>
      </details>}
      {!loading && versions.length >= 2 && <VersionComparison key={current.id + versions.length} id={current.id} versions={versions} />}
      {!readOnly && <section aria-label="Lịch sử phiên bản"><h3>Lịch sử phiên bản</h3>
        {loading ? <p role="status">Đang tải lịch sử…</p> : <ol className="document-version-list">{versions.map((version) => <li key={version.revision}>
          <div><strong>{version.version || "Bản đầu tiên"}{version.is_current ? " · Hiện tại" : ""}</strong><span>{version.original_file_name}</span><small>{new Date(version.uploaded_at).toLocaleString("vi-VN")} · {(version.file_size / 1024).toFixed(1)} KB</small></div>
          <button type="button" className="btn-secondary" title="Tải tệp phiên bản" disabled={progress !== null || downloading !== null} onClick={() => void download(version)} aria-label={`Tải phiên bản ${version.version || "đầu tiên"}`}>{downloading === version.revision ? "Đang tải…" : <AnimatedIcon name="download" size={19}/>}</button>
        </li>)}</ol>}
      </section>}
    </WorkspaceFormDialog>}
  </>;
}
