"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import AnimatedIcon, { type AnimatedIconName } from "./AnimatedIcon";
import AccountIdentity, { clearAccountProfile } from "./AccountIdentity";
import { buildLoginUrl } from "./authNavigation";
import ThemeControl from "./ThemeControl";

export interface WorkspaceLayoutProps {
  title: string;
  count?: number;
  sidebarAction?: ReactNode;
  children: ReactNode;
  activePath?: string;
  hideTitle?: boolean;
  headerContent?: ReactNode;
}

const userNavigation: { href: string; label: string; icon: AnimatedIconName }[] = [
  { href: "/documents", label: "Kho tài liệu", icon: "document" },
  { href: "/ask", label: "Hỏi đáp", icon: "chat" },
  { href: "/shares", label: "Liên kết đã chia sẻ", icon: "share" },
];
const adminNavigation: typeof userNavigation = [
  { href: "/admin/metrics", label: "Dashboard", icon: "chart" },
  { href: "/admin/documents", label: "Kho tài liệu", icon: "document" },
  { href: "/admin/ask", label: "Hỏi đáp", icon: "chat" },
  { href: "/admin/shares", label: "Quản lý chia sẻ", icon: "share" },
  { href: "/admin/users", label: "Tài khoản", icon: "user" },
  { href: "/admin/departments", label: "Phòng ban", icon: "building" },
  { href: "/admin/categories", label: "Danh mục", icon: "folder" },
];

export default function WorkspaceLayout({ title, count, sidebarAction, children, activePath, hideTitle, headerContent, admin = false }: WorkspaceLayoutProps & { admin?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const originalFetch = window.fetch;
    let isRedirecting = false;
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      if (response.status === 401 && !isRedirecting) {
        isRedirecting = true;
        alert("Hết phiên làm việc. Vui lòng đăng nhập lại!");
        sessionStorage.removeItem("access_token");
        clearAccountProfile();
        window.location.href = buildLoginUrl(window.location);
      }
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
      <button type="button" className="workspace-menu" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(!menuOpen)}>
        <AnimatedIcon name={menuOpen ? "close" : "list"} size={20} />{menuOpen ? "Đóng menu" : "Mở menu"}
      </button>
      <div id="workspace-navigation" className={`workspace-navigation${menuOpen ? " is-open" : ""}`}>
        {sidebarAction && <div className="workspace-sidebar-action">{sidebarAction}</div>}
        <p className="workspace-nav-label">{admin ? "KHÔNG GIAN QUẢN TRỊ" : "KHÔNG GIAN LÀM VIỆC"}</p>
        <nav aria-label={admin ? "Điều hướng quản trị" : "Điều hướng người dùng"}>
          {(admin ? adminNavigation : userNavigation).map(item => <Link key={item.href} href={item.href} className={activePath === item.href ? "active" : ""} aria-current={activePath === item.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>
            <AnimatedIcon name={item.icon} size={20} /><span>{item.label}</span>
          </Link>)}
        </nav>
        <div className="workspace-sidebar-footer">
          <button type="button" className="workspace-logout" onClick={() => { sessionStorage.removeItem("access_token"); clearAccountProfile(); window.location.href = "/"; }}><AnimatedIcon name="logout" size={18} />Đăng xuất</button>
        </div>
      </div>
    </aside>
    <main>
      <header className="workspace-header">
        <div className="workspace-context"><span>{admin ? "Quản trị hệ thống" : "Không gian làm việc"}</span><span aria-hidden="true">/</span><strong>{title}</strong></div>
        {headerContent && <div className="header-search">{headerContent}</div>}
        <div className="workspace-header-actions"><ThemeControl /><div className="header-account"><AccountIdentity fallbackName={admin ? "Quản trị viên" : "Người dùng"} fallbackInitial={admin ? "A" : "U"} /></div></div>
      </header>
      <div id="workspace-content" className="content" tabIndex={-1}>
        {!hideTitle && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">{admin ? "QUẢN LÝ & VẬN HÀNH" : "KHÁM PHÁ TRI THỨC"}</p><h1>{title}{count !== undefined && <span className="workspace-count">{count}</span>}</h1></div></div>}
        {children}
      </div>
    </main>
  </div>;
}
