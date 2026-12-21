"use client";

import { useRef, useEffect, useState, type FormEvent } from "react";
import { validityStatus, type DocumentValidity } from "@document-rag/contracts";
import { notifyDocumentsChanged } from "./documentEvents";
import styles from "./DocumentValidity.module.css";
import { ControlIcon } from "./ControlIcon";

const labels = { UNSPECIFIED: "Chưa đặt thời hạn", UPCOMING: "Chưa có hiệu lực", ACTIVE: "Đang có hiệu lực", EXPIRED: "Đã hết hiệu lực" };
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const date = (value: string) => value.split("-").reverse().join("/");

export function ValidityBadge({ period, detail = false }: { period?: DocumentValidity | null; detail?: boolean }) {
  const [today, setToday] = useState(() => calendar.format(new Date()));
  useEffect(() => {
    if (!period) return;
    const timer = window.setInterval(() => setToday(calendar.format(new Date())), 60000);
    return () => window.clearInterval(timer);
  }, [period]);
  const state = validityStatus(period, today);
  if (!detail && state === "UNSPECIFIED") return null;
  return <div className={styles.line}>
    <span className={styles.badge} data-state={state}>{labels[state]}</span>
    {detail && period?.from && period.until ? <span aria-label={`Từ ${date(period.from)} đến hết ${date(period.until)}`}>{date(period.from)} – {date(period.until)}</span> : <>
      {detail && period?.from && <span>Từ {date(period.from)}</span>}
      {period?.until && <span>Đến hết {date(period.until)}</span>}
    </>}
  </div>;
}

export function ValidityFields({ period }: { period?: DocumentValidity | null }) {
  const [start, setStart] = useState(period?.from ?? "");
  return <div className={styles.fields}>
    <label>Ngày có hiệu lực<input type="date" name="valid_from" defaultValue={start} onChange={e => setStart(e.target.value)} /></label>
    <label>Ngày hết hạn<input type="date" name="valid_until" min={start || undefined} defaultValue={period?.until ?? ""} /></label>
  </div>;
}

export function ValidityEditor({ period, url, token, onSaved }: {
  period?: DocumentValidity | null; url: string; token: string; onSaved: (value: DocumentValidity | null, updated: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (editing) dialog.current?.showModal();
  }, [editing]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const from = String(form.get("valid_from") || "") || null;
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
    {!editing ? <button type="button" title="Sửa thời hạn" aria-label="Sửa thời hạn" className={styles.edit} onClick={() => { setMessage(""); setEditing(true); }}><ControlIcon name="edit" /></button> :
      <dialog ref={dialog} aria-label="Sửa thời hạn" onCancel={event => {
        event.preventDefault();
        if (!busy) setEditing(false);
      }}>
      <form onSubmit={save}>
        <strong>Sửa thời hạn tài liệu</strong>
        <ValidityFields period={period} />
        <p>Ngày hết hạn được tính đến hết ngày theo giờ Việt Nam. Để trống cả hai ô để xóa thời hạn.</p>
        <div className={styles.line}>
          <button className="btn-action" disabled={busy}>{busy ? "Đang lưu…" : "Lưu thời hạn"}</button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setEditing(false); setMessage(""); }}>Hủy</button>
        </div>
              {message && <p role="alert">{message}</p>}
      </form></dialog>}
    {!editing && message && <p role="status">{message}</p>}
  </div>;
}
