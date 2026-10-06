"use client";

import AnimatedIcon from "./AnimatedIcon";

export default function DocumentBookmarkButton({ documentId, title, bookmarked, busy, onToggle, className = "document-bookmark-button" }: { documentId: string; title: string; bookmarked: boolean; busy: boolean; onToggle: (documentId: string) => void | Promise<void>; className?: string }) {
  const label = bookmarked ? `Bỏ đánh dấu ${title}` : `Đánh dấu ${title}`;
  return <button type="button" className={`${className} ${bookmarked ? "active" : ""}`} disabled={busy} aria-pressed={bookmarked} aria-label={label} title={bookmarked ? "Bỏ đánh dấu" : "Đánh dấu"} onClick={() => void onToggle(documentId)}><AnimatedIcon name="bookmark" size={20} className={bookmarked ? "is-bookmarked" : ""} /></button>;
}
