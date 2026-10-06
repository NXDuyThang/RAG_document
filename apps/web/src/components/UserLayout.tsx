"use client";

import AnimatedIcon from "./AnimatedIcon";

import React from "react";
import AccountIdentity, { clearAccountProfile } from "./AccountIdentity";
import { buildLoginUrl } from "./authNavigation";

interface UserLayoutProps {
  title: string;
  count?: number;
  sidebarAction?: React.ReactNode;
  children: React.ReactNode;
  activePath?: string;
  hideTitle?: boolean;
  headerContent?: React.ReactNode;
}

export default function UserLayout({ title, count, sidebarAction, children, activePath, hideTitle, headerContent }: UserLayoutProps) {
  const navItems = [
    { href: "/documents", label: "Kho tài liệu", icon: <AnimatedIcon name="document" size={20} /> },
    { href: "/ask", label: "Hỏi đáp", icon: <AnimatedIcon name="chat" size={20} /> },
    { href: "/shares", label: "Liên kết đã chia sẻ", icon: <AnimatedIcon name="share" size={20} /> },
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
        
        .dark-theme .badge {
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 0.75rem;
          font-weight: bold;
          text-transform: uppercase;
        }
        .dark-theme .badge.active { background-color: rgba(22, 101, 52, 0.5); color: #4ade80; border: 1px solid #166534; }
        .dark-theme .badge.locked, .dark-theme .badge.inactive { background-color: rgba(153, 27, 27, 0.5); color: #f87171; border: 1px solid #991b1b; }
        
        .dark-theme .btn-action { background-color: #2563eb; color: white; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .dark-theme .btn-action:hover { background-color: #1d4ed8; }
        .dark-theme .btn-secondary { background-color: #334155; color: white; border: none; padding: 10px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; }
        .dark-theme .btn-secondary:hover { background-color: #475569; }
      `}} />
      
      <div className="dark-theme">
        <aside>
          <div className="brand">
            <AnimatedIcon name="document" size={24} />
            Hệ thống Tài liệu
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
              <AnimatedIcon name="logout" size={20} />
              Đăng xuất
            </a>
          </nav>
        </aside>

        <main>
          <header>
            {headerContent && <div className="header-search">{headerContent}</div>}
            <div className="header-account" style={{ display: "flex", gap: "16px", alignItems: "center" }}>
               <AccountIdentity fallbackName="Người dùng" fallbackInitial="U" />
            </div>
          </header>

          <div className="content">
            {!hideTitle && <h2>{title} {count !== undefined && `(${count})`}</h2>}
            {children}
          </div>
        </main>
      </div>
    </>
  );
}
