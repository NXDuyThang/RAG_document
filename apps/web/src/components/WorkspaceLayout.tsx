"use client";

import { KnowledgeMark } from "./KnowledgeHubBrand";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import AnimatedIcon, { type AnimatedIconName } from "./AnimatedIcon";
import AccountIdentity, { clearAccountProfile } from "./AccountIdentity";
import { clearQuestionDraft, clearSessionActivity } from "./sessionRecovery";
import { workspaceApiBase } from "./workspaceSessionFetch";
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
  { href: "/admin/metrics", label: "Tổng quan", icon: "chart" },
  { href: "/admin/documents", label: "Kho tài liệu", icon: "document" },
  { href: "/admin/documents/submissions", label: "Duyệt tài liệu", icon: "upload" },
  { href: "/admin/ask", label: "Hỏi đáp", icon: "chat" },
  { href: "/admin/shares", label: "Quản lý chia sẻ", icon: "share" },
  { href: "/admin/users", label: "Tài khoản", icon: "user" },
  { href: "/admin/departments", label: "Phòng ban", icon: "building" },
  { href: "/admin/categories", label: "Danh mục", icon: "folder" },
  { href: "/admin/audit-logs", label: "Nhật ký hoạt động", icon: "list" },
];

export function PageHeader({title, count, children}: {title: string; count?: number; children?: ReactNode}) {
  return <header className="workspace-page-heading">
    <h1>{title}{count !== undefined && <span className="workspace-count">{count}</span>}</h1>
    {children && <div className="workspace-page-actions">{children}</div>}
  </header>;
}

export default function WorkspaceLayout({ title, count, sidebarAction, children, activePath, hideTitle, headerContent, pageActions, admin = false }: WorkspaceLayoutProps & { admin?: boolean }) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const restore = () => {
      try { setCompact(localStorage.getItem("compact-navigation") === "1"); } catch { /* Optional */ }
    };
    restore();
    window.addEventListener("storage", restore);
    return () => window.removeEventListener("storage", restore);
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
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
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    const token = sessionStorage.getItem("access_token");
    try {
      if (token) await fetch(`${workspaceApiBase}/auth/session/logout`, {
        method: "POST", headers: { authorization: `Bearer ${token}` }, keepalive: true, signal: AbortSignal.timeout(3000),
      });
    } catch { /* Clear browser credentials even if the API is unreachable. */ }
    clearQuestionDraft(sessionStorage);
    sessionStorage.removeItem("access_token");
    clearSessionActivity(sessionStorage);
    clearAccountProfile();
    window.location.href = "/";
  }

  return <div className="dark-theme workspace" data-compact={compact}>
    <a className="workspace-skip" href="#workspace-content">Chuyển đến nội dung</a>
    <aside className="workspace-sidebar">
      <Link aria-label="AI Knowledge Hub" className="brand" href={admin ? "/admin/documents" : "/documents"}>
        <span className="workspace-brand-mark"><KnowledgeMark /></span>
        <span>AI Knowledge Hub<small>TÀI LIỆU NỘI BỘ</small></span>
      </Link>
      <button type="button" className="toggle-navigation" aria-controls="workspace-navigation" aria-expanded={!compact}
        title={compact ? "Mở rộng menu" : "Thu gọn menu"} onClick={() => {
          setCompact(!compact);
          try { localStorage.setItem("compact-navigation", compact ? "0" : "1"); } catch { /* Optional */ }
        }}>
        <AnimatedIcon name="list" size={18} /><span>{compact ? "Mở rộng menu" : "Thu gọn menu"}</span>
      </button>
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
          {navigation.map(item => <Link title={item.label} aria-label={item.label} key={item.href} href={item.href} className={activePath === item.href ? "active" : ""} aria-current={activePath === item.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>
            <AnimatedIcon name={item.icon} size={20} /><span>{item.label}</span>
          </Link>)}
        </nav>
        <div className="workspace-sidebar-footer">
          <button type="button" className="workspace-logout" title="Đăng xuất" onClick={() => void logout()} disabled={loggingOut}><AnimatedIcon name="logout" size={18} />{loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}</button>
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
        {!hideTitle && <PageHeader title={title} count={count}>{pageActions}</PageHeader>}
        {children}
      </div>
    </main>
  </div>;
}
