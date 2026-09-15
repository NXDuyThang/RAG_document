"use client";

import { useCallback, useEffect, useState } from "react";
import type { BookmarkedDocumentDto } from "@document-rag/contracts";

export const documentBookmarksChangedEvent = "document-bookmarks-changed";

export function notifyDocumentBookmarksChanged() {
  window.dispatchEvent(new Event(documentBookmarksChangedEvent));
}

export function useDocumentBookmarks(apiBase: string, token: string) {
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`${apiBase}/documents/bookmarks?limit=20`, {
      headers: { authorization: `Bearer ${token}` },
      signal,
    });
    if (!response.ok) throw new Error();
    const body = await response.json() as { data?: BookmarkedDocumentDto[] };
    setBookmarkedIds(new Set((body.data ?? []).map((document) => document.id)));
    setError("");
  }, [apiBase, token]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((reason: unknown) => {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) setError("Không thể tải trạng thái đánh dấu.");
    });
    const refresh = () => { void load().catch(() => setError("Không thể tải trạng thái đánh dấu.")); };
    window.addEventListener(documentBookmarksChangedEvent, refresh);
    return () => {
      controller.abort();
      window.removeEventListener(documentBookmarksChangedEvent, refresh);
    };
  }, [load]);

  async function toggle(documentId: string) {
    const bookmarked = bookmarkedIds.has(documentId);
    setBusyId(documentId);
    setError("");
    try {
      const response = await fetch(`${apiBase}/documents/${documentId}/bookmark`, {
        method: bookmarked ? "DELETE" : "PUT",
        headers: { authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error();
      setBookmarkedIds((current) => {
        const next = new Set(current);
        if (bookmarked) next.delete(documentId); else next.add(documentId);
        return next;
      });
      notifyDocumentBookmarksChanged();
    } catch {
      setError(bookmarked ? "Không thể bỏ đánh dấu tài liệu." : "Không thể đánh dấu tài liệu.");
    } finally {
      setBusyId("");
    }
  }

  return { bookmarkedIds, busyId, error, toggle };
}
