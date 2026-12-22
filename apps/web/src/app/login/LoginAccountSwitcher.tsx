// Lucian UX/UI Prompt #037 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#037
"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import AnimatedIcon from "../../components/AnimatedIcon";

type Account = { id: string; name: string; avatarUrl?: string | null };

function SavedAccountAvatar({ name, url }: { name: string; url?: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return <span className="u037-ws" aria-hidden="true">
    {url && url !== failedUrl
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} />
      : name.charAt(0).toLocaleUpperCase("vi")}
  </span>;
}

export default function LoginAccountSwitcher({ accounts, selectedId, disabled, onSelect, onRemove }: {
  accounts: Account[];
  selectedId?: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const highlight = useRef<HTMLLIElement>(null);
  const selected = accounts.find(account => account.id === selectedId);

  function menuItems() {
    return Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
  }

  function showHighlight(row: HTMLLIElement) {
    highlight.current?.style.setProperty("--y", `${row.offsetTop}px`);
    highlight.current?.style.setProperty("--h", `${row.offsetHeight}px`);
    list.current?.classList.add("is-hl");
  }

  function close() {
    setOpen(false);
    list.current?.classList.remove("is-hl");
  }

  useEffect(() => {
    if (!open) return;
    const selectedItem = list.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    (selectedItem ?? menuItems()[0])?.focus();
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
        list.current?.classList.remove("is-hl");
      }
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
      trigger.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    if (event.target === trigger.current && !open) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!open || !list.current?.contains(event.target as Node)) return;
    const items = menuItems();
    const index = items.indexOf(event.target as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    event.preventDefault();
    items[next]?.focus();
  }

  function choose(id: string) {
    trigger.current?.focus();
    close();
    onSelect(id);
  }

  function remove(id: string) {
    trigger.current?.focus();
    close();
    onRemove(id);
  }

  return <div
    ref={root}
    className={`u037${open ? " is-open" : ""}`}
    onKeyDown={navigate}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
  >
    <button ref={trigger} className="u037-chip" type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-controls="saved-account-list" onClick={() => { if (open) close(); else setOpen(true); }}>
      {selected ? <SavedAccountAvatar name={selected.name} url={selected.avatarUrl} /> : <span className="u037-ico"><AnimatedIcon name="add" size={20} /></span>}
      <span className="u037-copy">
        <b>{selected?.name ?? "Chọn tài khoản"}</b>
        {selected && <small>Chuyển tài khoản</small>}
      </span>
      <svg className="u037-car" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 12l4-4 4 4" /></svg>
    </button>
    <div className="u037-menu" onPointerLeave={() => list.current?.classList.remove("is-hl")}>
      <ul ref={list} id="saved-account-list" className="u037-list" role="menu" aria-label="Tài khoản đã ghi nhớ" aria-hidden={!open}>
        <li ref={highlight} className="u037-hl" role="presentation" />
        {accounts.map((account, index) => <li
          key={account.id} className="u037-row" role="none" style={{ "--i": index } as CSSProperties}
          onPointerEnter={event => showHighlight(event.currentTarget)} onFocus={event => showHighlight(event.currentTarget)}
        >
          <button type="button" className="u037-it" role="menuitemradio" aria-checked={selectedId === account.id} tabIndex={open ? 0 : -1} onClick={() => choose(account.id)}>
            <SavedAccountAvatar name={account.name} url={account.avatarUrl} />
            <span className="u037-copy">{account.name}<small>{account.id}</small></span>
            <svg className="u037-ck" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9.5l3.5 3.5L14 6" /></svg>
          </button>
          <button type="button" className="u037-remove" title="Xóa khỏi danh sách đã nhớ" role="menuitem" tabIndex={open ? 0 : -1} aria-label={`Xóa tài khoản đã ghi nhớ ${account.name}`} onClick={() => remove(account.id)}><AnimatedIcon name="close" size={18} /></button>
        </li>)}
        <li className="u037-sep" role="separator" />
        <li className="u037-row" role="none" style={{ "--i": accounts.length } as CSSProperties} onPointerEnter={event => showHighlight(event.currentTarget)} onFocus={event => showHighlight(event.currentTarget)}>
          <button type="button" className="u037-it" role="menuitem" tabIndex={open ? 0 : -1} onClick={() => choose("")}><span className="u037-ico"><AnimatedIcon name="add" size={19} /></span>Dùng tài khoản khác</button>
        </li>
      </ul>
    </div>
  </div>;
}
