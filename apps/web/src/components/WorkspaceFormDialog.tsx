"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Native modal focus containment, Escape and focus restoration for admin forms. */
export default function WorkspaceFormDialog({ titleId, busy = false, onClose, children }: {
  titleId: string; busy?: boolean; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      if (modal.open) modal.close();
      document.body.style.overflow = overflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return <dialog ref={dialog} className="modal-overlay workspace-form-dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy}
    onKeyDown={event => {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const modal = event.currentTarget;
      const stops = Array.from(modal.querySelectorAll<HTMLElement>(
        'button,input,select,textarea,a[href],summary,[tabindex],[contenteditable="true"]'
      )).filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && !el.closest("[inert]") &&
        el.getClientRects().length && getComputedStyle(el).visibility === "visible");
      const first = stops[0], last = stops.at(-1);
      if (!first || !last) { event.preventDefault(); return; }
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }}
    onMouseDown={event => { if (event.target === event.currentTarget && !busy && event.currentTarget.querySelector(".share-dialog")) onClose(); }}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    {children}
  </dialog>;
}
