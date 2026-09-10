"use client";
import { FormEvent, useState } from "react";
import type { LoginResponse } from "@document-rag/contracts";
import { ACCOUNT_PROFILE_STORAGE_KEY } from "../components/AccountIdentity";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(`${apiBase}/auth/login`, { 
        method: "POST", 
        headers: { "content-type": "application/json" }, 
        body: JSON.stringify({ username: data.get("username"), password: data.get("password") }) 
      });
      if (!response.ok) {
        if (response.status === 503) throw new Error("Dịch vụ xác thực NKS đang tạm thời không khả dụng.");
        throw new Error("Tên đăng nhập hoặc mật khẩu không đúng.");
      }
      const body = await response.json() as LoginResponse;
      sessionStorage.setItem("access_token", body.data.access_token);
      sessionStorage.setItem(ACCOUNT_PROFILE_STORAGE_KEY, JSON.stringify(body.data.account_profile));
      window.location.href = body.data.user.role === "ADMIN" ? "/admin/users" : "/documents";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tên đăng nhập hoặc mật khẩu không đúng.");
    } finally { 
      setBusy(false); 
    }
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        body { margin: 0; padding: 0; }
        .login-wrapper {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #0f172a;
          background-image: 
            radial-gradient(at 0% 0%, hsla(253,16%,7%,1) 0, transparent 50%), 
            radial-gradient(at 50% 0%, hsla(225,39%,30%,0.2) 0, transparent 50%), 
            radial-gradient(at 100% 0%, hsla(339,49%,30%,0.2) 0, transparent 50%);
          font-family: 'Inter', sans-serif;
          margin: 0;
          color: white;
        }
        .login-card {
          background: rgba(30, 41, 59, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          padding: 48px;
          border-radius: 24px;
          width: 100%;
          max-width: 440px;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
          animation: fadeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .login-title {
          font-size: 2rem;
          font-weight: 800;
          margin-bottom: 8px;
          background: linear-gradient(to right, #60a5fa, #a78bfa);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          text-align: center;
          margin-top: 0;
        }
        .login-subtitle {
          color: #94a3b8;
          text-align: center;
          margin-bottom: 32px;
          font-size: 0.95rem;
        }
        .input-group {
          margin-bottom: 24px;
        }
        .input-group label {
          display: block;
          margin-bottom: 8px;
          color: #cbd5e1;
          font-size: 0.9rem;
          font-weight: 500;
        }
        .input-group input {
          width: 100%;
          padding: 14px 16px;
          background: rgba(15, 23, 42, 0.6);
          border: 1px solid #334155;
          border-radius: 12px;
          color: white;
          font-size: 1rem;
          transition: all 0.2s;
          outline: none;
          box-sizing: border-box;
        }
        .input-group input:focus {
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2);
          background: rgba(15, 23, 42, 0.8);
        }
        .password-input-wrap {
          position: relative;
        }
        .password-input-wrap input {
          padding-right: 56px;
        }
        .password-visibility-btn {
          position: absolute;
          top: 0;
          right: 8px;
          bottom: 0;
          display: grid;
          place-items: center;
          width: 40px;
          height: 40px;
          margin: auto 0;
          padding: 0;
          color: #93c5fd;
          border: 0;
          background: transparent;
          cursor: pointer;
        }
        .password-visibility-btn svg { display: block; width: 21px; height: 21px; }
        .password-visibility-btn:hover { color: #dbeafe; }
        .password-visibility-btn:focus-visible { outline: 2px solid #60a5fa; border-radius: 6px; }
        .login-btn {
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, #2563eb, #4f46e5);
          color: white;
          border: none;
          border-radius: 12px;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: 8px;
        }
        .login-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 25px -5px rgba(37, 99, 235, 0.4);
        }
        .login-btn:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }
        .error-message {
          background: rgba(239, 68, 68, 0.1);
          color: #f87171;
          padding: 12px;
          border-radius: 8px;
          border: 1px solid rgba(239, 68, 68, 0.2);
          margin-bottom: 24px;
          font-size: 0.9rem;
          text-align: center;
        }
      `}} />
      <div className="login-wrapper">
        <div className="login-card">
          <h1 className="login-title">Đăng nhập</h1>
          <p className="login-subtitle">Kho tài liệu nội bộ và quản trị hệ thống</p>
          
          <form onSubmit={login}>
            {error && <div className="error-message" role="alert">{error}</div>}
            
            <div className="input-group">
              <label>Tên đăng nhập hoặc email</label>
              <input name="username" minLength={3} maxLength={254} required autoComplete="username" placeholder="Nhập tên đăng nhập hoặc email..." />
            </div>
            
            <div className="input-group">
              <label>Mật khẩu</label>
              <div className="password-input-wrap"><input name="password" type={passwordVisible ? "text" : "password"} minLength={1} maxLength={128} required autoComplete="current-password" placeholder="••••••••" /><button type="button" className="password-visibility-btn" aria-label={passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible
                ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 4.2A10.7 10.7 0 0112 4c5 0 9 5 9 8a10.2 10.2 0 01-2 3.5"/><path d="M6.6 6.6C4.4 8 3 10.3 3 12c0 3 4 8 9 8a9.8 9.8 0 004.1-.9"/></svg>
                : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>}
              </button></div>
            </div>
            
            <button className="login-btn" disabled={busy}>
              {busy ? "Đang xử lý..." : "Đăng nhập hệ thống"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
