"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import AnimatedIcon, { type AnimatedIconName } from "./AnimatedIcon";
import AccountIdentity, { clearAccountProfile } from "./AccountIdentity";
import { clearQuestionDraft, clearSessionActivity, expireSession } from "./sessionRecovery";
import ThemeControl from "./ThemeControl";
import NotificationCenter from "./NotificationCenter";

export interface WorkspaceLayoutProps {
  title: string;
  count?: number;
  sidebarAction?: ReactNode;
  children: ReactNode;
  activePath?: string;
  hideTitle?: boolean;
  headerContent?: ReactNode;
  pageActions?: ReactNode;
}

const userNavigation: { href: string; label: string; icon: AnimatedIconName }[] = [
  { href: "/documents", label: "Kho tài liệu", icon: "document" },
  { href: "/documents/submissions", label: "Tài liệu đã gửi", icon: "upload" },
  { href: "/ask", label: "Hỏi đáp", icon: "chat" },
  { href: "/shares", label: "Chia sẻ nội bộ", icon: "share" },
];
const adminNavigation: typeof userNavigation = [
  { href: "/admin/metrics", label: "Dashboard", icon: "chart" },
  { href: "/admin/documents", label: "Kho tài liệu", icon: "document" },
  { href: "/admin/documents/submissions", label: "Duyệt tài liệu", icon: "upload" },
  { href: "/admin/ask", label: "Hỏi đáp", icon: "chat" },
  { href: "/admin/shares", label: "Quản lý chia sẻ", icon: "share" },
  { href: "/admin/users", label: "Tài khoản", icon: "user" },
  { href: "/admin/departments", label: "Phòng ban", icon: "building" },
  { href: "/admin/categories", label: "Danh mục", icon: "folder" },
  { href: "/admin/audit-logs", label: "Nhật ký hoạt động", icon: "list" },
];

export default function WorkspaceLayout({ title, count, sidebarAction, children, activePath, hideTitle, headerContent, pageActions, admin = false }: WorkspaceLayoutProps & { admin?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  const navigation = admin ? adminNavigation : userNavigation;
  const shortcuts = admin ? [adminNavigation[0]!, adminNavigation[1]!, adminNavigation[3]!] : [userNavigation[0]!, userNavigation[2]!, userNavigation[3]!];
  useEffect(() => {
    if (!menuOpen) return;
    menuPanel.current?.focus();
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [menuOpen]);
  useEffect(() => {
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      const url = args[0] instanceof Request ? args[0].url : String(args[0]);
      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
      if (response.status === 401 && url.startsWith(`${apiBase}/`) && !url.endsWith("/auth/session/activity")) expireSession();
      return response;
    };
    return () => { window.fetch = originalFetch; };
  }, []);

  return <div className="dark-theme workspace">
    <a className="workspace-skip" href="#workspace-content">Chuyển đến nội dung</a>
    <aside className="workspace-sidebar">
      <Link className="brand" href={admin ? "/admin/documents" : "/documents"}>
        <span className="workspace-brand-mark"><AnimatedIcon name="document" size={23} /></span>
        <span>Kho tri thức<small>TÀI LIỆU NỘI BỘ</small></span>
      </Link>
      <nav className="workspace-mobile-nav" aria-label="Truy cập nhanh">
        {shortcuts.map(item => <Link key={item.href} href={item.href} aria-current={activePath === item.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>
          <AnimatedIcon name={item.icon} size={20} /><span>{item.href.endsWith("/documents") ? "Tài liệu" : item.href.endsWith("/shares") ? "Chia sẻ" : item.label}</span>
        </Link>)}
        <button ref={menuButton} type="button" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(open => !open)}>
          <AnimatedIcon name={menuOpen ? "close" : "list"} size={20} /><span>{menuOpen ? "Đóng" : "Menu"}</span>
        </button>
      </nav>
      {menuOpen && <div className="workspace-menu-backdrop" aria-hidden="true" onPointerDown={() => { setMenuOpen(false); menuButton.current?.focus(); }} />}
      <div id="workspace-navigation" ref={menuPanel} tabIndex={-1} className={`workspace-navigation${menuOpen ? " is-open" : ""}`} onBlur={event => {
        if (menuOpen && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== menuButton.current) setMenuOpen(false);
      }}>
        {sidebarAction && <div className="workspace-sidebar-action">{sidebarAction}</div>}
        <p className="workspace-nav-label">{admin ? "KHÔNG GIAN QUẢN TRỊ" : "KHÔNG GIAN LÀM VIỆC"}</p>
        <nav aria-label={admin ? "Điều hướng quản trị" : "Điều hướng người dùng"}>
          {navigation.map(item => <Link key={item.href} href={item.href} className={activePath === item.href ? "active" : ""} aria-current={activePath === item.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>
            <AnimatedIcon name={item.icon} size={20} /><span>{item.label}</span>
          </Link>)}
        </nav>
        <div className="workspace-sidebar-footer">
          <button type="button" className="workspace-logout" onClick={() => { clearQuestionDraft(sessionStorage); sessionStorage.removeItem("access_token"); clearSessionActivity(sessionStorage); clearAccountProfile(); window.location.href = "/"; }}><AnimatedIcon name="logout" size={18} />Đăng xuất</button>
        </div>
      </div>
    </aside>
    <main>
      <header className="workspace-header">
        <div className="workspace-context"><span>{admin ? "Quản trị hệ thống" : "Không gian làm việc"}</span><span aria-hidden="true">/</span><strong>{title}</strong></div>
        {headerContent && <div className="header-search">{headerContent}</div>}
        <div className="workspace-header-actions"><NotificationCenter /><ThemeControl /><div className="header-account"><AccountIdentity fallbackName={admin ? "Quản trị viên" : "Người dùng"} fallbackInitial={admin ? "A" : "U"} /></div></div>
      </header>
      <div id="workspace-content" className="content" tabIndex={-1}>
        {!hideTitle && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">{admin ? "QUẢN LÝ & VẬN HÀNH" : "KHÁM PHÁ TRI THỨC"}</p><h1>{title}{count !== undefined && <span className="workspace-count">{count}</span>}</h1></div>{pageActions && <div className="workspace-page-actions">{pageActions}</div>}</div>}
        {children}
      </div>
    </main>
  </div>;
}
