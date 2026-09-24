"use client";

import React from "react";
import AccountIdentity, { clearAccountProfile } from "./AccountIdentity";
import FloatingDocumentChat from "./FloatingDocumentChat";
import { buildLoginUrl } from "./authNavigation";

interface AdminLayoutProps {
  title: string;
  count?: number;
  sidebarAction?: React.ReactNode;
  children: React.ReactNode;
  activePath?: string;
  hideTitle?: boolean;
  headerContent?: React.ReactNode;
}

export default function AdminLayout({ title, count, sidebarAction, children, activePath, hideTitle, headerContent }: AdminLayoutProps) {
  const navItems = [
    { href: "/admin/users", label: "Tài khoản", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg> },
    { href: "/admin/departments", label: "Phòng ban", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg> },
    { href: "/admin/categories", label: "Danh mục", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg> },
    { href: "/admin/documents", label: "Tài liệu (Files)", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg> },
    { href: "/admin/shares", label: "Quản lý chia sẻ", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.6" y1="10.5" x2="15.4" y2="6.5"></line><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"></line></svg> },
    { href: "/admin/history", label: "Lịch sử hỏi đáp", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 16 14"></polyline></svg> },
    { href: "/admin/metrics", label: "Số liệu", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="4" y1="20" x2="4" y2="10"></line><line x1="10" y1="20" x2="10" y2="4"></line><line x1="16" y1="20" x2="16" y2="13"></line><line x1="22" y1="20" x2="2" y2="20"></line></svg> },
  ];
  React.useEffect(() => {
    if (typeof window === "undefined") return;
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
    
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        .dark-theme {
          background-color: #1a202c;
          color: #e2e8f0;
          min-height: 100vh;
          display: flex;
          font-family: Inter, sans-serif;
          margin: 0;
          position: absolute;
          top: 0; left: 0; right: 0; bottom: 0;
        }
        .dark-theme * { box-sizing: border-box; }
        .dark-theme aside {
          width: 250px;
          background-color: #0f172a;
          padding: 24px;
          display: flex;
          flex-direction: column;
          border-right: 1px solid #334155;
        }
        .dark-theme .brand { font-size: 1.2rem; font-weight: bold; margin-bottom: 32px; color: white; display: flex; align-items: center; gap: 8px; }
        .dark-theme .primary-btn {
          background-color: #2563eb;
          color: white;
          border: none;
          padding: 12px;
          border-radius: 8px;
          font-weight: bold;
          cursor: pointer;
          margin-bottom: 32px;
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 8px;
        }
        .dark-theme .primary-btn:hover { background-color: #1d4ed8; }
        .dark-theme nav { display: flex; flex-direction: column; gap: 8px; }
        .dark-theme nav a {
          color: #94a3b8;
          text-decoration: none;
          padding: 10px 12px;
          border-radius: 6px;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .dark-theme nav a:hover, .dark-theme nav a.active {
          background-color: #1e293b;
          color: white;
        }
        
        .dark-theme main { flex: 1; display: flex; flex-direction: column; height: 100vh; }
        .dark-theme header {
          padding: 24px 32px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #334155;
          background: #1e293b;
          gap: 24px;
        }
        .dark-theme .header-search { flex: 1; min-width: 0; }
        .dark-theme .header-account { flex-shrink: 0; margin-left: auto; }
        .dark-theme .content { padding: 32px; flex: 1; overflow-y: auto; }
        .dark-theme h2 { margin: 0 0 24px 0; font-size: 1.5rem; color: white; }
        
        /* Grid and List styles for cards */
        .dark-theme .grid-view {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 24px;
        }
        
        .dark-theme .card {
          background-color: #1e293b;
          border-radius: 12px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          border: 1px solid #334155;
          position: relative;
          transition: transform 0.2s, box-shadow 0.2s;
        }
        .dark-theme .card:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
        }
        .dark-theme .card-icon {
          width: 48px;
          height: 48px;
          border-radius: 8px;
          display: flex;
          justify-content: center;
          align-items: center;
          font-weight: bold;
          font-size: 14px;
          margin-bottom: 16px;
          color: white;
          background-color: #475569;
        }
        .dark-theme .card-icon.pdf { background-color: #ef4444; }
        .dark-theme .card-icon.doc { background-color: #3b82f6; }
        .dark-theme .card-icon.xls { background-color: #22c55e; }
        .dark-theme .card-icon.user { background-color: #8b5cf6; }
        .dark-theme .card-icon.dept { background-color: #f59e0b; }
        .dark-theme .card-icon.cat { background-color: #ec4899; }
        
        .dark-theme .card-title {
          font-weight: 600;
          margin-bottom: 8px;
          color: white;
          text-decoration: none;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .dark-theme .card-title:hover { text-decoration: underline; }
        
        .dark-theme .card-meta {
          font-size: 0.8rem;
          color: #94a3b8;
          display: flex;
          flex-direction: column;
          gap: 4px;
          margin-top: auto;
        }
        
        .dark-theme .card-actions {
          position: absolute;
          top: 16px;
          right: 16px;
          display: flex;
          gap: 8px;
        }
        .dark-theme .icon-btn {
          background: none;
          border: none;
          color: #94a3b8;
          cursor: pointer;
          padding: 4px;
          border-radius: 4px;
        }
        .dark-theme .icon-btn:hover { background-color: #334155; color: white; }
        
        /* Table Styles for data management pages */
        .dark-theme .table-view {
          background-color: #1e293b;
          border-radius: 12px;
          border: 1px solid #334155;
          overflow: hidden;
        }
        .dark-theme .data-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }
        .dark-theme .data-table th, .dark-theme .data-table td {
          padding: 16px;
          border-bottom: 1px solid #334155;
        }
        .dark-theme .data-table th {
          background-color: #0f172a;
          color: #cbd5e1;
          font-weight: 600;
          font-size: 0.9rem;
        }
        .dark-theme .data-table tr:last-child td {
          border-bottom: none;
        }
        .dark-theme .data-table tbody tr:hover {
          background-color: #334155;
        }
        .dark-theme .badge {
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 0.75rem;
          font-weight: bold;
          text-transform: uppercase;
        }
        .dark-theme .badge.active { background-color: rgba(22, 101, 52, 0.5); color: #4ade80; border: 1px solid #166534; }
        .dark-theme .badge.locked, .dark-theme .badge.inactive { background-color: rgba(153, 27, 27, 0.5); color: #f87171; border: 1px solid #991b1b; }
        .dark-theme .badge.admin { background-color: rgba(55, 48, 163, 0.5); color: #818cf8; border: 1px solid #3730a3; }
        .dark-theme .badge.user { background-color: rgba(30, 64, 175, 0.5); color: #60a5fa; border: 1px solid #1e40af; }
        
        /* Modal Styles */
        .dark-theme .modal-overlay {
          position: fixed; top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0,0,0,0.7);
          display: flex; justify-content: center; align-items: center;
          z-index: 100;
        }
        .dark-theme .modal {
          background: #1e293b;
          padding: 32px;
          border-radius: 16px;
          width: 500px;
          max-width: 90%;
          border: 1px solid #334155;
          max-height: 90vh;
          overflow-y: auto;
        }
        .dark-theme .modal h3 { margin-top: 0; margin-bottom: 24px; color: white; }
        .dark-theme .modal label { display: block; margin-bottom: 16px; font-size: 0.9rem; color: #cbd5e1; font-weight: 500; }
        .dark-theme .modal input[type="text"], .dark-theme .modal input[type="file"], .dark-theme .modal input[type="password"], .dark-theme .modal select, .dark-theme .modal textarea {
          width: 100%; padding: 10px; margin-top: 6px;
          background: #0f172a; border: 1px solid #334155; color: white; border-radius: 6px; font-family: inherit;
        }
        .dark-theme .modal-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px; }
        .dark-theme .btn-cancel { background: transparent; color: #94a3b8; border: 1px solid #334155; padding: 10px 16px; border-radius: 6px; cursor: pointer; }
        .dark-theme .btn-submit { background: #2563eb; color: white; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .dark-theme .btn-submit:hover { background: #1d4ed8; }
        
        .dark-theme .btn-action { background-color: #2563eb; color: white; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .dark-theme .btn-action:hover { background-color: #1d4ed8; }
        .dark-theme .btn-secondary { background-color: #334155; color: white; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .dark-theme .btn-secondary:hover { background-color: #475569; }
        .dark-theme .danger-btn { background-color: transparent; color: #ef4444; border: 1px solid #ef4444; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .dark-theme .danger-btn:hover { background-color: rgba(239, 68, 68, 0.1); }
      `}} />
      
      <div className="dark-theme">
        <aside>
          <div className="brand">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
            Quản trị Hệ thống
          </div>
          
          {sidebarAction}

          <nav style={{ flex: 1 }}>
            {navItems.map(item => (
              <a key={item.href} href={item.href} className={activePath === item.href ? "active" : ""}>
                {item.icon}
                {item.label}
              </a>
            ))}
            <a style={{ marginTop: "auto" }} href="#" onClick={(e) => { e.preventDefault(); sessionStorage.removeItem("access_token"); clearAccountProfile(); window.location.href = "/"; }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
              Đăng xuất
            </a>
          </nav>
        </aside>

        <main>
          <header>
            {headerContent && <div className="header-search">{headerContent}</div>}
            <div className="header-account" style={{ display: "flex", gap: "16px", alignItems: "center" }}>
               <AccountIdentity fallbackName="Quản trị viên" fallbackInitial="A" />
            </div>
          </header>

          <div className="content">
            {!hideTitle && <h2>{title} {count !== undefined && `(${count})`}</h2>}
            {children}
          </div>
        </main>
      </div>
      <FloatingDocumentChat documentBasePath="/admin/documents" />
    </>
  );
}
