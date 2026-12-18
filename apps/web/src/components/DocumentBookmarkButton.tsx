// Lucian UX/UI Prompt #012 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#012
"use client";

import { useId, useState } from "react";

const ribbonPath = "M6 4h32a2 2 0 0 1 2 2v46l-18-12L4 52V6a2 2 0 0 1 2-2z";
const ribbonDots = Array.from({ length: 8 }, (_, index) => index);

export default function DocumentBookmarkButton({ documentId, title, bookmarked, busy, onToggle, className = "document-bookmark-button" }: { documentId: string; title: string; bookmarked: boolean; busy: boolean; onToggle: (documentId: string) => void | Promise<void>; className?: string }) {
  const label = bookmarked ? `Bỏ đánh dấu ${title}` : `Đánh dấu ${title}`;
  const gradientId = useId();
  const [animate, setAnimate] = useState(false);
  return <button type="button" className={`${className} ux u012${bookmarked ? " active" : ""}${bookmarked && animate ? " is-burst" : ""}`} disabled={busy}
    aria-pressed={bookmarked} aria-label={label} title={bookmarked ? "Bỏ đánh dấu" : "Đánh dấu"} onClick={() => {
      setAnimate(!bookmarked && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      void onToggle(documentId);
    }}>
    <span className="u012-ring" aria-hidden="true" />
    <svg className="u012-icon" viewBox="0 0 44 56" aria-hidden="true">
      <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFC14D" /><stop offset="1" stopColor="#FF6B6B" /></linearGradient></defs>
      <path className="u012-in" fill={`url(#${gradientId})`} d={ribbonPath} />
      <path className="u012-out" d={ribbonPath} />
    </svg>
    <span className="u012-particles" aria-hidden="true" onAnimationEnd={() => setAnimate(false)}>{ribbonDots.map(dot => <i key={dot} />)}</span>
  </button>;
}
