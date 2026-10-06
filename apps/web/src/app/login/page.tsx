"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { LoginResponse } from "@document-rag/contracts";
import { ACCOUNT_PROFILE_STORAGE_KEY } from "../../components/AccountIdentity";
import { postLoginDestination } from "../../components/authNavigation";
import { AUTH_SERVICE_MESSAGE, loginErrorMessage } from "../loginError";

const SAVED_USERNAME_KEY = "document.login.usernames";
const LEGACY_SAVED_USERNAME_KEY = "document.login.username";
const SAVED_PROFILES_KEY = "document.login.profiles";
type SavedProfile = { displayName: string; avatarUrl: string | null };

function SavedAccountAvatar({ name, url }: { name: string; url?: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return <span className="saved-account-avatar" aria-hidden="true">{url && !failed
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : name.charAt(0).toLocaleUpperCase("vi")}</span>;
}

export default function LoginPage({ searchParams }: { searchParams?: { returnTo?: string | string[] } }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberUsername, setRememberUsername] = useState(false);
  const [rememberedAccounts, setRememberedAccounts] = useState<string[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<Record<string, SavedProfile>>({});
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const accountsDropdown = useRef<HTMLDetailsElement>(null);
  const selectedProfile = savedProfiles[username.trim().toLowerCase()];

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SAVED_USERNAME_KEY) ?? localStorage.getItem(LEGACY_SAVED_USERNAME_KEY);
      let parsed: unknown = [];
      try { parsed = stored ? JSON.parse(stored) as unknown : []; } catch { parsed = stored ?? []; }
      const accounts = Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string" && value.trim().length > 0) : typeof parsed === "string" ? [parsed] : [];
      const uniqueAccounts = [...new Set(accounts.map((account) => account.trim()))];
      if (uniqueAccounts.length > 0) { setRememberedAccounts(uniqueAccounts); setUsername(uniqueAccounts[0]!); setRememberUsername(true); }
    } catch { /* Storage can be disabled; login still works. */ }
  }, []);

  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(SAVED_PROFILES_KEY) ?? "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      const profiles: Record<string, SavedProfile> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (!value || typeof value !== "object") continue;
        const profile = value as Partial<SavedProfile>;
        profiles[key] = { displayName: typeof profile.displayName === "string" ? profile.displayName : key, avatarUrl: typeof profile.avatarUrl === "string" && /^https?:\/\//i.test(profile.avatarUrl) ? profile.avatarUrl : null };
      }
      setSavedProfiles(profiles);
    } catch { /* Saved avatars are optional. */ }
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: username.trim(), password }) });
      if (!response.ok) { setError(loginErrorMessage(response.status)); return; }
      const body = await response.json() as LoginResponse;
      if (rememberUsername && username.trim()) {
        const nextAccounts = [username.trim(), ...rememberedAccounts.filter((account) => account.toLowerCase() !== username.trim().toLowerCase())];
        const profile = body.data.account_profile;
        const nextProfiles = { ...savedProfiles, [username.trim().toLowerCase()]: { displayName: profile.display_name || username.trim(), avatarUrl: profile.avatar_url && /^https?:\/\//i.test(profile.avatar_url) ? profile.avatar_url : null } };
        setRememberedAccounts(nextAccounts); setSavedProfiles(nextProfiles);
        try {
          localStorage.setItem(SAVED_USERNAME_KEY, JSON.stringify(nextAccounts));
          localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(nextProfiles));
        } catch { /* Remembering the account is best effort only. */ }
      }
      sessionStorage.setItem("access_token", body.data.access_token);
      sessionStorage.setItem(ACCOUNT_PROFILE_STORAGE_KEY, JSON.stringify(body.data.account_profile));
      window.location.href = postLoginDestination(searchParams?.returnTo, body.data.user.role);
    } catch { setError(AUTH_SERVICE_MESSAGE); } finally { setBusy(false); }
  }

  return <>
    <style dangerouslySetInnerHTML={{ __html: `
      @keyframes loginFadeIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes loginSpin { to { transform: rotate(360deg); } }
      body { margin: 0; }
      .login-wrapper { min-height: 100vh; display: grid; place-items: center; padding: 30px; color: #e2e8f0; background: radial-gradient(circle at 10% 0%, rgba(59,130,246,.16), transparent 35%), radial-gradient(circle at 100% 100%, rgba(79,70,229,.14), transparent 38%), #0f172a; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
      .login-layout { width: min(520px, 100%); animation: loginFadeIn .5s ease-out; }
      .login-card { padding: clamp(27px, 5vw, 44px); border: 1px solid rgba(148,163,184,.2); border-radius: 22px; background: rgba(30,41,59,.78); box-shadow: 0 28px 70px rgba(2,6,23,.42), inset 0 1px rgba(255,255,255,.06); backdrop-filter: blur(14px); }
      .login-card-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; margin-bottom: 28px; }
      .login-card h2 { margin: 0; color: #f8fafc; font-size: 1.55rem; }
      .login-card-header p { margin: 7px 0 0; color: #94a3b8; font-size: .85rem; }
      .login-home-link { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 10px; border: 1px solid #475569; border-radius: 8px; color: #bfdbfe; background: rgba(15,23,42,.42); font-size: .78rem; text-decoration: none; white-space: nowrap; transition: border-color .2s, background .2s, color .2s; }
      .login-home-link:hover { border-color: #60a5fa; color: #f8fafc; background: rgba(37,99,235,.16); }
      .error-message { display: flex; gap: 9px; margin-bottom: 20px; padding: 12px 13px; border: 1px solid rgba(248,113,113,.3); border-radius: 9px; color: #fecaca; background: rgba(127,29,29,.24); font-size: .84rem; line-height: 1.45; }
      .input-group { margin-bottom: 18px; }
      .input-group label { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 8px; color: #cbd5e1; font-size: .84rem; font-weight: 650; }
      .input-group input { width: 100%; padding: 13px 14px; box-sizing: border-box; border: 1px solid #475569; border-radius: 10px; outline: none; color: #f8fafc; background: rgba(15,23,42,.72); font: inherit; transition: border-color .2s, box-shadow .2s; }
      .input-group input::placeholder { color: #64748b; }
      .input-group input:focus { border-color: #60a5fa; box-shadow: 0 0 0 3px rgba(59,130,246,.2); }
      .username-input-wrap { position: relative; }
      .username-input-wrap input { padding-left: 56px; }
      .username-input-wrap > .saved-account-avatar { position: absolute; top: 50%; left: 12px; width: 30px; height: 30px; transform: translateY(-50%); pointer-events: none; }
      .password-input-wrap { position: relative; }
      .password-input-wrap input { padding-right: 52px; }
      .password-visibility-btn { position: absolute; top: 0; right: 7px; bottom: 0; display: grid; place-items: center; width: 38px; height: 38px; margin: auto 0; padding: 0; border: 0; border-radius: 6px; color: #93c5fd; background: transparent; cursor: pointer; }
      .password-visibility-btn:hover { color: #dbeafe; background: rgba(59,130,246,.12); }
      .password-visibility-btn:focus-visible { outline: 2px solid #60a5fa; }
      .password-visibility-btn svg { width: 20px; height: 20px; }
      .caps-lock-warning { display: block; margin-top: 7px; color: #fbbf24; font-size: .75rem; }
      .remembered-accounts { position: relative; margin-top: 9px; }
      .remembered-accounts summary { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid #475569; border-radius: 10px; color: #bfdbfe; background: #0f172a; cursor: pointer; font-size: .78rem; list-style: none; transition: border-color .15s, background .15s; }
      .remembered-accounts summary:hover,.remembered-accounts[open] summary { border-color: #60a5fa; background: #172554; }
      .remembered-accounts summary::-webkit-details-marker { display: none; }
      .saved-account-chevron { flex: 0 0 18px; width: 18px; height: 18px; margin-left: auto; transition: transform .15s; }
      .remembered-accounts[open] .saved-account-chevron { transform: rotate(180deg); }
      .saved-account-avatar { display: grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px; overflow: hidden; border: 1px solid #475569; border-radius: 50%; color: #dbeafe; background: #1e3a8a; font-size: .85rem; font-weight: 750; }
      .saved-account-avatar img { width: 100%; height: 100%; object-fit: cover; }
      .saved-account-copy { display: grid; gap: 3px; min-width: 0; text-align: left; }
      .saved-account-copy strong,.saved-account-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .saved-account-copy strong { color: #e2e8f0; font-size: .8rem; font-weight: 650; }
      .saved-account-copy small { color: #94a3b8; font-size: .7rem; }
      .remembered-accounts summary:focus-visible,.remembered-accounts button:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
      .remembered-account-list { position: absolute; z-index: 5; top: calc(100% + 5px); left: 0; right: 0; max-height: 220px; overflow-y: auto; padding: 5px; border: 1px solid #475569; border-radius: 8px; background: #0f172a; box-shadow: 0 12px 24px rgba(2,6,23,.4); }
      .remembered-account { display: flex; align-items: center; min-width: 0; overflow: hidden; border-radius: 5px; }
      .remembered-account-select,.remembered-account-remove { width: auto; min-height: 0; margin: 0; padding: 9px 10px; border: 0; border-radius: 5px; color: #bfdbfe; background: transparent !important; box-shadow: none !important; cursor: pointer; font: inherit; font-size: .78rem; }
      .remembered-account-select { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; overflow: hidden; text-align: left; }
      .remembered-account-select:hover,.remembered-account-remove:hover { color: #fff; background: rgba(37,99,235,.2) !important; }
      .remembered-account-remove { flex: 0 0 34px; color: #94a3b8; font-size: 1.1rem; line-height: 1; }
      .login-options { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin: 3px 0 22px; padding-top: 1px; font-size: .78rem; }
      .remember-label { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 8px; color: #94a3b8; cursor: pointer; white-space: nowrap; }
      .remember-label input { flex: 0 0 16px; width: 16px; height: 16px; margin: 0; accent-color: #3b82f6; }
      .help-button { display: inline; flex: 0 0 auto; width: auto; max-width: 100%; min-width: 0; margin: 0 0 0 auto; padding: 3px 0; border: 0; color: #93c5fd; background: transparent !important; box-shadow: none !important; cursor: pointer; font: inherit; text-align: right; white-space: nowrap; }
      .help-button:hover:not(:disabled) { color: #dbeafe; background: transparent !important; box-shadow: none !important; text-decoration: underline; transform: none; }
      .help-panel { margin: -8px 0 18px; padding: 12px 13px; border: 1px solid #334155; border-radius: 9px; color: #cbd5e1; background: rgba(15,23,42,.62); font-size: .78rem; line-height: 1.55; }
      .help-panel strong { display: block; margin-bottom: 3px; color: #f8fafc; }
      .login-btn { display: flex; align-items: center; justify-content: center; gap: 9px; width: 100%; min-height: 48px; padding: 12px 14px; border: 0; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #2563eb, #4f46e5); font: inherit; font-size: .95rem; font-weight: 700; cursor: pointer; transition: transform .2s, box-shadow .2s, opacity .2s; }
      .login-btn:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(37,99,235,.28); }
      .login-btn:disabled { opacity: .68; cursor: not-allowed; }
      .login-spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.35); border-top-color: #fff; border-radius: 50%; animation: loginSpin .7s linear infinite; }
      @media (max-width: 760px) { .login-wrapper { padding: 20px 14px; }.login-card { padding: 28px 22px; }.login-card-header { align-items: center; }.login-home-link { display: inline-flex; } }
    ` }} />
    <main className="login-wrapper"><div className="login-layout">
      <section className="login-card" aria-labelledby="login-title"><div className="login-card-header"><div><h2 id="login-title">Đăng nhập hệ thống</h2><p>Sử dụng tài khoản của bạn để tiếp tục</p></div><a className="login-home-link" href="/">← Trang chủ</a></div>
        <form onSubmit={login}>
          {error && <div className="error-message" role="alert"><span aria-hidden="true">!</span><span>{error}</span></div>}
          <div className="input-group">
            <label htmlFor="login-username">Tên đăng nhập hoặc email</label>
            <div className="username-input-wrap">
              <SavedAccountAvatar name={selectedProfile?.displayName || username.trim() || "?"} url={selectedProfile?.avatarUrl} />
              <input id="login-username" name="username" value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} minLength={3} maxLength={254} required autoComplete="username" placeholder="Nhập tên đăng nhập hoặc email" />
            </div>
            {rememberedAccounts.length > 0 && <details className="remembered-accounts" ref={accountsDropdown} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }} onKeyDown={(event) => { if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}>
              <summary><span className="saved-account-copy"><strong>Tài khoản đã lưu</strong><small>{rememberedAccounts.length} tài khoản · Chọn để đăng nhập</small></span><svg className="saved-account-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
              <div className="remembered-account-list" aria-label="Tài khoản đã ghi nhớ">
                {rememberedAccounts.map((account) => <div className="remembered-account" key={account}>
                  <button type="button" className="remembered-account-select" title={account} onClick={() => {
                    setUsername(account); setPassword(""); setCapsLockOn(false); setError("");
                    if (accountsDropdown.current) accountsDropdown.current.open = false;
                    document.getElementById("login-password")?.focus();
                  }}><SavedAccountAvatar name={savedProfiles[account.toLowerCase()]?.displayName || account} url={savedProfiles[account.toLowerCase()]?.avatarUrl} /><span className="saved-account-copy"><strong>{savedProfiles[account.toLowerCase()]?.displayName || account}</strong>{savedProfiles[account.toLowerCase()]?.displayName && savedProfiles[account.toLowerCase()]?.displayName !== account && <small>{account}</small>}</span></button>
                  <button type="button" className="remembered-account-remove" aria-label={`Xóa tài khoản đã ghi nhớ ${account}`} onClick={() => {
                    const nextAccounts = rememberedAccounts.filter((saved) => saved !== account);
                    setRememberedAccounts(nextAccounts);
                    const nextProfiles = { ...savedProfiles }; delete nextProfiles[account.toLowerCase()]; setSavedProfiles(nextProfiles);
                    try { localStorage.setItem(SAVED_USERNAME_KEY, JSON.stringify(nextAccounts)); localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(nextProfiles)); localStorage.removeItem(LEGACY_SAVED_USERNAME_KEY); } catch { /* best effort only */ }
                  }}>×</button>
                </div>)}
              </div>
            </details>}
          </div>
          <div className="input-group"><label htmlFor="login-password"><span>Mật khẩu</span><span>{password.length > 0 ? `${password.length}/128` : ""}</span></label><div className="password-input-wrap"><input id="login-password" name="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} onKeyUp={(event) => setCapsLockOn(event.getModifierState("CapsLock"))} type={passwordVisible ? "text" : "password"} minLength={1} maxLength={128} required autoComplete="current-password" placeholder="Nhập mật khẩu" /><button type="button" className="password-visibility-btn" aria-label={passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 002.8 2.8"/><path d="M9.9 4.2A10.7 10.7 0 0112 4c5 0 9 5 9 8a10.2 10.2 0 01-2 3.5"/><path d="M6.6 6.6C4.4 8 3 10.3 3 12c0 3 4 8 9 8a9.8 9.8 0 004.1-.9"/></svg> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>}</button></div>{capsLockOn && <small className="caps-lock-warning" role="status">Caps Lock đang bật</small>}</div>
          <div className="login-options"><label className="remember-label"><input type="checkbox" checked={rememberUsername} onChange={(event) => setRememberUsername(event.target.checked)} /> Ghi nhớ tài khoản</label><button type="button" className="help-button" onClick={() => setHelpOpen((open) => !open)}>{helpOpen ? "Đóng hỗ trợ" : "Quên mật khẩu?"}</button></div>
          {helpOpen && <div className="help-panel" role="note"><strong>Cần đặt lại mật khẩu?</strong>Vui lòng liên hệ quản trị viên hoặc bộ phận phụ trách tài khoản nội bộ. Vì lý do bảo mật, hệ thống không gửi mật khẩu qua email.</div>}
          <button className="login-btn" disabled={busy}>{busy && <span className="login-spinner" aria-hidden="true" />}{busy ? "Đang xác thực…" : "Đăng nhập hệ thống"}</button>
        </form>
      </section>
    </div></main>
  </>;
}
