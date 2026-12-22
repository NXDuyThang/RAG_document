"use client";

import { useRef, useState } from "react";
import AnimatedIcon from "./AnimatedIcon";

interface Props {
  onReload: () => Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  busyLabel?: string;
  ariaLabel?: string;
}

export default function DocumentReloadButton({ onReload, disabled, loading, label = "Làm mới", busyLabel = "Đang tải…", ariaLabel }: Props) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const active = busy || loading;
  async function reload() {
    if (pending.current || disabled || loading) return;
    pending.current = true; setBusy(true);
    try { await onReload(); }
    finally { pending.current = false; setBusy(false); }
  }
  return <button type="button" className="document-reload-button" disabled={disabled || active} aria-busy={active} title={ariaLabel || label} aria-label={ariaLabel} onClick={() => void reload()}>
    <span className={active ? "document-action-spinner" : undefined}><AnimatedIcon name="reload" size={18} /></span>
    <span>{active ? busyLabel : label}</span>
  </button>;
}
