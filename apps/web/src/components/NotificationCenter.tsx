"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { NotificationDto } from "@document-rag/contracts";
import { documentsChangedEvent } from "./documentEvents";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Inbox { data: NotificationDto[]; meta: { page: number; total_pages: number; unread: number } }

export default function NotificationCenter() {
  const [inbox, setInbox] = useState<Inbox>({ data: [], meta: { page: 1, total_pages: 0, unread: 0 } });
  const [page, setPage] = useState(1), [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null), trigger = useRef<HTMLButtonElement>(null), sequence = useRef(0);
  const titleId = useId(), router = useRouter();
  const token = typeof window === "undefined" ? "" : sessionStorage.getItem("access_token") ?? "";
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!token) return;
    const current = ++sequence.current;
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/notifications?page=${page}&limit=10`, { cache: "no-store", signal, headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Không tải được thông báo. Hãy thử lại.");
      const body = await response.json() as Inbox;
      if (current !== sequence.current || signal?.aborted) return;
      if (page > Math.max(1, body.meta.total_pages)) { setPage(Math.max(1, body.meta.total_pages)); return; }
      setInbox(body); setError("");
    } catch (e) { if (current === sequence.current && !signal?.aborted) setError((e as Error).message); }
    finally { if (current === sequence.current && !signal?.aborted) setLoading(false); }
  }, [page, token]);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => { if (!document.hidden) void load(controller.signal); };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener(documentsChangedEvent, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener(documentsChangedEvent, refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);
  useEffect(() => {
    const modal = dialog.current;
    const button = trigger.current;
    if (!open || !modal) return;
    modal.showModal(); void load();
    return () => { if (modal.open) modal.close(); button?.focus(); };
  }, [open, load]);

  async function read(ids: string[], href?: string) {
    setSaving(true); setError("");
    try {
      const response = await fetch(`${apiBase}/notifications/read`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ ids }) });
      if (!response.ok) throw new Error("Thông báo có thể đã thay đổi. Hãy tải lại để kiểm tra.");
      await load();
      if (href) { setOpen(false); router.push(href); }
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }
  const unreadOnPage = inbox.data.filter(item => !item.read).map(item => item.id);
  return <div className="notification-center">
    <button ref={trigger} type="button" className="notification-trigger" aria-label={`Thông báo${inbox.meta.unread ? `, ${inbox.meta.unread} chưa đọc` : ""}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {inbox.meta.unread > 0 && <span className="notification-count" aria-hidden="true">{inbox.meta.unread > 99 ? "99+" : inbox.meta.unread}</span>}
    </button>
    {open && <dialog ref={dialog} className="notification-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); setOpen(false); }}>
      <header><div><h2 id={titleId}>Thông báo</h2><p>{inbox.meta.unread} chưa đọc</p></div><button type="button" onClick={() => setOpen(false)} aria-label="Đóng thông báo">Đóng</button></header>
      <div className="notification-toolbar"><button type="button" disabled={loading || saving} onClick={() => void load()}>Tải lại</button><button type="button" disabled={loading || saving || !unreadOnPage.length} onClick={() => void read(unreadOnPage)}>Đánh dấu trang này đã đọc</button></div>
      {error && <p role="alert" className="notification-error">{error}</p>}
      <div className="notification-items" aria-busy={loading}>
        {!inbox.data.length && <p className="notification-empty" role="status">{loading ? "Đang tải thông báo…" : error ? "Chưa tải được danh sách thông báo." : "Bạn chưa có thông báo nào."}</p>}
        {inbox.data.map(item => <article key={item.id} className={item.read ? "is-read" : "is-unread"}>
          <a href={item.href} aria-disabled={saving} onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); if (!saving) void read([item.id], item.href); } }}><strong>{item.title}{!item.read && <span className="notification-unread-dot" aria-label="Chưa đọc" />}</strong><span>{item.document_title}</span>{item.message && <p>{item.message}</p>}<time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("vi-VN")}</time></a>
        </article>)}
      </div>
      <footer><span>Trang {page} / {Math.max(1, inbox.meta.total_pages)}</span><div><button type="button" disabled={loading || saving || page <= 1} onClick={() => setPage(p => p - 1)}>Trước</button><button type="button" disabled={loading || saving || page >= inbox.meta.total_pages} onClick={() => setPage(p => p + 1)}>Sau</button></div></footer>
    </dialog>}
  </div>;
}
