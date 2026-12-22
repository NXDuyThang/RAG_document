"use client";

import { useRef, useEffect, useId, useState, type FormEvent } from "react";
import { validityStatus, type DocumentValidity } from "@document-rag/contracts";
import { notifyDocumentsChanged } from "./documentEvents";
import styles from "./DocumentValidity.module.css";
import { ControlIcon } from "./ControlIcon";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "./WorkspaceFormDialog";

const labels = { UNSPECIFIED: "Chưa đặt thời hạn", UPCOMING: "Chưa có hiệu lực", ACTIVE: "Đang có hiệu lực", EXPIRED: "Đã hết hiệu lực" };
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const date = (value: string) => value.split("-").reverse().join("/");

export function ValidityBadge({ period, detail = false, compact = false }: { period?: DocumentValidity | null; detail?: boolean; compact?: boolean }) {
  const [today, setToday] = useState(() => calendar.format(new Date()));
  useEffect(() => {
    if (!period) return;
    const timer = window.setInterval(() => setToday(calendar.format(new Date())), 60000);
    return () => window.clearInterval(timer);
  }, [period]);
  const state = validityStatus(period, today);
  if (!detail && state === "UNSPECIFIED") return null;
  return <div className={compact ? `${styles.line} ${styles.compact}` : styles.line}>
    <span className={styles.badge} data-state={state}>{labels[state]}</span>
    {detail && period?.from && period.until ? <span aria-label={`Từ ${date(period.from)} đến hết ${date(period.until)}`}>{date(period.from)} – {date(period.until)}</span> : <>
      {detail && period?.from && <span>Từ {date(period.from)}</span>}
      {period?.until && <time dateTime={period.until} title={compact ? `Đến hết ${date(period.until)}` : undefined}>{compact ? "Đến " : "Đến hết "}{date(period.until)}</time>}
    </>}
  </div>;
}

export function ValidityFields({ period }: { period?: DocumentValidity | null }) {
  const start = period?.from ?? calendar.format(new Date());
  const [typed, setTyped] = useState(period?.until ? date(period.until) : "");
  const picker = useRef<HTMLInputElement>(null);
  const end = typed.split("/").reverse().join("-");
  const valid = /^\d{4}-\d{2}-\d{2}$/u.test(end) && !Number.isNaN(Date.parse(end))
    && new Date(end).toISOString().slice(0,10) === end;
  const error = !typed ? "" : !valid ? "Nhập ngày hợp lệ theo dạng dd/MM/yyyy."
    : end < start ? "Ngày hết hạn phải từ " + date(start) + " trở đi." : "";
  return <div className={styles.fields}>
    <span>Có hiệu lực từ {date(start)}{!period && " (ngày tải lên theo giờ Việt Nam)"}</span>
    <div>
      <label>Ngày hết hạn (tùy chọn)
        <input placeholder="dd/MM/yyyy" maxLength={10} value={typed}
          onChange={event => {
            const value = event.target.value;
            const next = /^\d{8}$/u.test(value) ? value.slice(0,2)+"/"+value.slice(2,4)+"/"+value.slice(4) : value;
            setTyped(next);
          }}
          ref={input => { input?.setCustomValidity(error); }} aria-invalid={Boolean(error)} />
      </label>
      <input type="hidden" name="valid_until" value={error ? "" : end} />
      <span className={styles.picker}>
        <button type="button" className="btn-secondary" onClick={() => picker.current?.showPicker?.()}>Chọn từ lịch</button>
        <input type="date" className={styles.calendar} tabIndex={-1} ref={picker} aria-label="Lịch ngày hết hạn"
          min={start} value={valid ? end : ""} onChange={event => setTyped(date(event.target.value))} />
      </span>
      {error && <small role="alert">{error}</small>}
    </div>
  </div>;
}

export function ValidityEditor({ period, url, token, onSaved }: {
  period?: DocumentValidity | null; url: string; token: string; onSaved: (value: DocumentValidity | null, updated: string) => void
}) {
  const titleId = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  function close() {
    setEditing(false);
    setMessage("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const from = period?.from ?? null;
    const until = String(form.get("valid_until") || "") || null;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(url, { method: "PATCH", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: JSON.stringify({ validity: from || until ? { from, until } : null }) });
      if (!res.ok) {
        setMessage(res.status === 400 ? "Kiểm tra lại ngày hiệu lực và ngày hết hạn." : "Không thể lưu. Hãy tải lại trang và thử lại.");
        return;
      }
      const { data } = await res.json();
      onSaved(data.validity, data.updated_at);
      setEditing(false);
      setMessage("Đã cập nhật thời hạn.");
      notifyDocumentsChanged();
    } catch { setMessage("Không thể kết nối máy chủ."); }
    finally { setBusy(false); }
  }
  return <div className={styles.editor}>
    <ValidityBadge period={period} detail />
    <button ref={opener} type="button" title="Sửa thời hạn" aria-label="Sửa thời hạn" aria-haspopup="dialog" className={styles.edit} onClick={() => { setMessage(""); setEditing(true); }}><ControlIcon name="edit" /></button>
    {editing && <WorkspaceFormDialog dialogClassName="hub-validity" titleId={titleId} busy={busy} onClose={close} returnFocus={opener}>
      <form onSubmit={save}>
        <WorkspaceDialogHeader titleId={titleId} busy={busy} onClose={close}>Sửa thời hạn tài liệu</WorkspaceDialogHeader>
        <ValidityFields period={period} />
        <p>Ngày hết hạn được tính đến hết ngày theo giờ Việt Nam. Để trống ngày hết hạn nếu tài liệu không hết hạn.</p>
        {message && <p role="alert">{message}</p>}
        <div className="workspace-dialog-actions">
          <button type="button" className="btn-secondary" disabled={busy} onClick={close}>Hủy</button>
          <button type="submit" className="btn-action" data-dialog-action="primary" disabled={busy}>{busy ? "Đang lưu…" : "Lưu thời hạn"}</button>
        </div>
      </form>
    </WorkspaceFormDialog>}
    {!editing && message && <p role="status" data-feedback="success">{message}</p>}
  </div>;
}
