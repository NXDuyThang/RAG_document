"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import AnimatedIcon from "./AnimatedIcon";

export function WorkspaceDialogHeader({ titleId, children, busy, onClose, closeLabel = "Đóng hộp thoại" }: {
  titleId: string; children: ReactNode; busy?: boolean; onClose: () => void; closeLabel?: string;
}) {
  return <header className="workspace-dialog-header">
    <h2 id={titleId}>{children}</h2>
    <button className="workspace-dialog-close" type="button" disabled={busy} onClick={onClose} aria-label={closeLabel} title={closeLabel}>
      <AnimatedIcon name="close" size={20} />
    </button>
  </header>;
}

/** Native modal focus containment, Escape and focus restoration for workspace forms. */
export default function WorkspaceFormDialog({ titleId, descriptionId, dialogId, busy = false, onClose, children, dialogClassName, returnFocus, dismissOnBackdrop = false }: {
  titleId: string; busy?: boolean; onClose: () => void; children: ReactNode;
  descriptionId?: string; dialogId?: string; dialogClassName?: string;
  returnFocus?: RefObject<HTMLElement | null>; dismissOnBackdrop?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const opener = returnFocus?.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const overflow = document.body.style.overflow;
    modal.showModal();
    modal.querySelector<HTMLElement>("[data-dialog-autofocus]")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      if (modal.open) modal.close();
      document.body.style.overflow = overflow;
      if (opener?.isConnected) opener.focus();
    };
  }, [returnFocus]);
  return <dialog ref={dialog} id={dialogId} className={dialogClassName ?? "modal-overlay workspace-form-dialog"} aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={busy}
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
    onMouseDown={event => {
      if (!dismissOnBackdrop || event.target !== event.currentTarget || busy) return;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (!dialogClassName || event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
    }}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    {children}
  </dialog>;
}
