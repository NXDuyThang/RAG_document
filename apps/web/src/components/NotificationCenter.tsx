// Lucian UX/UI Prompt #074 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#074
"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { NotificationDto } from "@document-rag/contracts";
import { documentsChangedEvent } from "./documentEvents";
import AnimatedIcon from "./AnimatedIcon";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface Inbox { data: NotificationDto[]; meta: { page: number; total_pages: number; unread: number } }

export default function NotificationCenter() {
  const [inbox, setInbox] = useState<Inbox>({ data: [], meta: { page: 1, total_pages: 0, unread: 0 } });
  const [page, setPage] = useState(1), [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState("");
  const [bellAnimation, setBellAnimation] = useState(0);
  const [newRows, setNewRows] = useState<Set<string>>(() => new Set());
  const center = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null), closeButton = useRef<HTMLButtonElement>(null), sequence = useRef(0);
  const previousInbox = useRef<Inbox>();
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
      const previous = previousInbox.current;
      if (previous && body.meta.unread > previous.meta.unread) {
        setBellAnimation(animation => animation + 1);
        if (previous.meta.page === body.meta.page) {
          const known = new Set(previous.data.map(item => item.id));
          setNewRows(new Set(body.data.filter(item => !item.read && !known.has(item.id)).map(item => item.id)));
        }
      }
      if (previous?.meta.page !== body.meta.page) setNewRows(new Set());
      previousInbox.current = body;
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
  function closePanel() {
    setOpen(false);
    setNewRows(new Set());
    trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const button = trigger.current, dropdown = panel.current;
    if (!button || !dropdown) return;
    function positionPanel() {
      if (!button || !dropdown) return;
      const anchor = button.getBoundingClientRect();
      const viewport = document.documentElement.clientWidth;
      const gutter = 12;
      const width = Math.min(420, viewport - gutter * 2);
      const left = Math.max(gutter, Math.min(anchor.right - width, viewport - width - gutter));
      dropdown.style.setProperty("--notice-top", `${anchor.bottom + 10}px`);
      dropdown.style.setProperty("--notice-left", `${left}px`);
      dropdown.style.setProperty("--notice-width", `${width}px`);
      dropdown.style.setProperty("--notice-arrow", `${anchor.left + anchor.width / 2 - left}px`);
    }
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !center.current?.contains(event.target)) {
        setOpen(false);
        setNewRows(new Set());
      }
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      setNewRows(new Set());
      button?.focus();
    }
    positionPanel();
    closeButton.current?.focus({ preventScroll: true });
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  async function read(ids: string[], href?: string) {
    setSaving(true); setError("");
    try {
      const response = await fetch(`${apiBase}/notifications/read`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ ids }) });
      if (!response.ok) throw new Error("Thông báo có thể đã thay đổi. Hãy tải lại để kiểm tra.");
      await load();
      if (href) { closePanel(); router.push(href); }
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }
  const unreadOnPage = inbox.data.filter(item => !item.read).map(item => item.id);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const visibleItems = unreadOnly ? inbox.data.filter(item => !item.read) : inbox.data;
  return <div ref={center} className="notification-center ux u074" onBlur={event => {
    if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false);
      setNewRows(new Set());
    }
  }}>
    <button ref={trigger} type="button" className="notification-trigger u074-bell" aria-label={`Thông báo${inbox.meta.unread ? `, ${inbox.meta.unread} chưa đọc` : ""}`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${titleId}-panel` : undefined}
      onClick={() => { if (open) closePanel(); else { setOpen(true); void load(); } }}>
      <svg key={`bell-${bellAnimation}`} className={bellAnimation ? "u074-ring" : undefined} aria-hidden="true" viewBox="0 0 22 22" width="22" height="22"><path d="M5.5 15V10a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14zM9 18.5a2 2 0 0 0 4 0" /></svg>
      {inbox.meta.unread > 0 && <span key={`badge-${bellAnimation}`} className={`notification-count u074-badge${bellAnimation ? " u074-pop" : ""}`} aria-hidden="true">{inbox.meta.unread > 99 ? "99+" : inbox.meta.unread}</span>}
    </button>
    {open && <section ref={panel} id={`${titleId}-panel`} className="notification-dialog u074-pan" role="dialog" aria-labelledby={titleId}>
      <header><div><h2 id={titleId}>Thông báo</h2><p role="status">{inbox.meta.unread} chưa đọc</p></div><button ref={closeButton} type="button" onClick={closePanel} aria-label="Đóng thông báo"><AnimatedIcon name="close" size={18}/></button></header>
      <div className="notification-toolbar"><button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>Tất cả</button>
        <button type="button" aria-pressed={unreadOnly} title="Chưa đọc trên trang này" onClick={() => setUnreadOnly(true)}>Chưa đọc</button>
        <button type="button" disabled={loading || saving} aria-busy={loading} title="Làm mới" aria-label="Làm mới thông báo" onClick={() => void load()}><AnimatedIcon name="reload" size={18}/></button><button type="button" disabled={loading || saving || !unreadOnPage.length} aria-label="Đánh dấu trang này đã đọc" title="Đánh dấu trang này đã đọc" onClick={() => void read(unreadOnPage)}><AnimatedIcon name="check" size={18}/></button></div>
      {error && <p role="alert" className="notification-error">{error}</p>}
      <div className="notification-items" aria-busy={loading}>
        {!inbox.data.length && <p className="notification-empty" role="status">{loading ? "Đang tải thông báo…" : error ? "Chưa tải được danh sách thông báo." : "Bạn chưa có thông báo nào."}</p>}
        {unreadOnly && inbox.data.length > 0 && !visibleItems.length && <p>Trang này đã đọc hết.</p>}
        {visibleItems.map(item => <article key={item.id} className={`${item.read ? "is-read" : "is-unread"}${newRows.has(item.id) ? " u074-new" : ""}`}>
          <a className="u074-row" href={item.href} aria-disabled={saving} onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); if (!saving) void read([item.id], item.href); } }}>
            <span className="u074-av" aria-hidden="true"><AnimatedIcon name="document" size={17} /></span>
            <span className="u074-tx"><strong>{item.title}</strong><span>{item.document_title}</span>{item.message && <span>{item.message}</span>}<time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("vi-VN")}</time></span>
            <span className="notification-unread-dot u074-dot" role="img" aria-hidden={item.read} aria-label={item.read ? undefined : "Chưa đọc"} />
          </a>
        </article>)}
      </div>
      <footer><span>Trang {page} / {Math.max(1, inbox.meta.total_pages)}</span><div><button type="button" disabled={loading || saving || page <= 1} onClick={() => setPage(p => p - 1)}>Trước</button><button type="button" disabled={loading || saving || page >= inbox.meta.total_pages} onClick={() => setPage(p => p + 1)}>Sau</button></div></footer>
    </section>}
  </div>;
}
