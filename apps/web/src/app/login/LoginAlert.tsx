// Lucian UX/UI Prompt #072 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#072
"use client";

import { useEffect, useRef, useState } from "react";

export default function LoginAlert({ id, title, message, tone, onDismiss }: {
  id?: string;
  title: string;
  message: string;
  tone: "error" | "warning" | "info";
  onDismiss: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const alert = useRef<HTMLDivElement>(null);
  const announceError = tone !== "info";

  useEffect(() => {
    if (announceError) alert.current?.focus();
  }, [announceError]);

  return <div className={`u072-it${dismissed ? " gone" : ""}`} aria-hidden={dismissed}>
    <div>
      <div ref={alert} id={id} className="u072-a" data-tone={tone} role={announceError ? "alert" : "status"} tabIndex={-1}>
        <span className="u072-ic" aria-hidden="true"><svg viewBox="0 0 16 16">
          {tone === "info" ? <path d="M8 7.5v4M8 4.8h.01" /> : <path d="M8 4.5v4M8 11.2h.01" />}
        </svg></span>
        <div className="u072-tx"><b>{title}</b><p>{message}</p></div>
        <button className="u072-x" type="button" tabIndex={dismissed ? -1 : undefined} aria-label={`Đóng thông báo: ${title}`} onClick={() => { setDismissed(true); onDismiss(); }}>
          <svg viewBox="0 0 13 13" aria-hidden="true"><path d="M3 3l7 7M10 3l-7 7" /></svg>
        </button>
      </div>
    </div>
  </div>;
}
