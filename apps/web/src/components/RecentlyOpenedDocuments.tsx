"use client";

import { useCallback, useEffect, useState } from "react";
import type { BookmarkedDocumentDto, RecentlyOpenedDocumentDto } from "@document-rag/contracts";
import { formatDocumentDate } from "./documentView";
import DocumentBookmarkButton from "./DocumentBookmarkButton";
import { documentBookmarksChangedEvent, notifyDocumentBookmarksChanged } from "./documentBookmarks";
import { documentsChangedEvent } from "./documentEvents";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
type ShelfDocument = RecentlyOpenedDocumentDto | BookmarkedDocumentDto;

export default function RecentlyOpenedDocuments({ admin = false }: { admin?: boolean }) {
  const [recent, setRecent] = useState<RecentlyOpenedDocumentDto[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkedDocumentDto[]>([]);
  const [activeTab, setActiveTab] = useState<"recent" | "bookmarks">("recent");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const token = sessionStorage.getItem("access_token") ?? "";
    const headers = { authorization: `Bearer ${token}` };
    const [recentResponse, bookmarkResponse] = await Promise.all([
      fetch(`${apiBase}/documents/recent?limit=8`, { headers, signal }),
      fetch(`${apiBase}/documents/bookmarks?limit=20`, { headers, signal }),
    ]);
    if (!recentResponse.ok || !bookmarkResponse.ok) throw new Error();
    const [recentBody, bookmarkBody] = await Promise.all([
      recentResponse.json() as Promise<{ data?: RecentlyOpenedDocumentDto[] }>,
      bookmarkResponse.json() as Promise<{ data?: BookmarkedDocumentDto[] }>,
    ]);
    setRecent(recentBody.data ?? []);
    setBookmarks(bookmarkBody.data ?? []);
    setError("");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((reason: unknown) => {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) setError("Không thể tải tài liệu gần đây và đã đánh dấu.");
    });
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const refresh = () => { void load().catch(() => setError("Không thể tải tài liệu gần đây và đã đánh dấu.")); };
    window.addEventListener(documentBookmarksChangedEvent, refresh);
    window.addEventListener(documentsChangedEvent, refresh);
    window.addEventListener("focus", refresh);
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 30_000);
    return () => {
      window.removeEventListener(documentBookmarksChangedEvent, refresh);
      window.removeEventListener(documentsChangedEvent, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.clearInterval(interval);
    };
  }, [load]);

  async function toggleBookmark(document: ShelfDocument) {
    const bookmarked = bookmarks.some((item) => item.id === document.id);
    setBusyId(document.id); setError("");
    try {
      const token = sessionStorage.getItem("access_token") ?? "";
      const response = await fetch(`${apiBase}/documents/${document.id}/bookmark`, { method: bookmarked ? "DELETE" : "PUT", headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      if (bookmarked) setBookmarks((items) => items.filter((item) => item.id !== document.id));
      else setBookmarks((items) => [{ ...document, bookmarked_at: new Date().toISOString() }, ...items]);
      notifyDocumentBookmarksChanged();
    } catch { setError(bookmarked ? "Không thể bỏ đánh dấu tài liệu." : "Không thể đánh dấu tài liệu."); }
    finally { setBusyId(""); }
  }

  const documents: ShelfDocument[] = activeTab === "recent" ? recent : bookmarks;
  return <section className="document-activity" aria-labelledby="document-activity-heading">
    <div className="document-activity-heading">
      <h3 id="document-activity-heading">Tài liệu của bạn</h3>
      <div className="document-activity-tabs" role="tablist" aria-label="Loại tài liệu cá nhân">
        <button type="button" role="tab" aria-selected={activeTab === "recent"} className={activeTab === "recent" ? "active" : ""} onClick={() => setActiveTab("recent")}>Gần đây ({recent.length})</button>
        <button type="button" role="tab" aria-selected={activeTab === "bookmarks"} className={activeTab === "bookmarks" ? "active" : ""} onClick={() => setActiveTab("bookmarks")}>Đã đánh dấu ({bookmarks.length})</button>
      </div>
    </div>
    {error && <p className="document-activity-error" aria-live="polite">{error}</p>}
    {documents.length === 0 ? <p className="document-activity-empty">{activeTab === "recent" ? "Chưa có tài liệu mở gần đây." : "Chưa có tài liệu được đánh dấu."}</p> : <div className="document-activity-list" role="tabpanel">
      {documents.map((document) => {
        const bookmarked = bookmarks.some((item) => item.id === document.id);
        const timestamp = "recently_opened_at" in document ? document.recently_opened_at : document.bookmarked_at;
        return <article key={document.id} className="document-activity-row">
          <span className={`document-file-type ${document.file_type.toLowerCase()}`}>{document.file_type}</span>
          <a href={`${admin ? "/admin" : ""}/documents/${document.id}`}><strong>{document.title}</strong><small>{document.document_code ?? "Không có mã"}</small></a>
          <time dateTime={timestamp}>{"recently_opened_at" in document ? "Mở " : "Đánh dấu "}{formatDocumentDate(timestamp)}</time>
          <DocumentBookmarkButton documentId={document.id} title={document.title} bookmarked={bookmarked} busy={busyId === document.id} onToggle={() => toggleBookmark(document)} />
        </article>;
      })}
    </div>}
  </section>;
}
