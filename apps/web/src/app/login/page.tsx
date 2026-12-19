// Lucian UX/UI Prompt #403 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#403
"use client";
import Link from "next/link";
import "./lucian-sign-in.css";
import "./lucian-login-feedback.css";
import LoginAccountSwitcher from "./LoginAccountSwitcher";
import LoginAlert from "./LoginAlert";

import AnimatedIcon from "../../components/AnimatedIcon";

import { FormEvent, useEffect, useState } from "react";
import type { LoginResponse } from "@document-rag/contracts";
import { ACCOUNT_PROFILE_STORAGE_KEY } from "../../components/AccountIdentity";
import { postLoginDestination } from "../../components/authNavigation";
import { AUTH_SERVICE_MESSAGE, AUTH_TIMEOUT_MESSAGE, INVALID_CREDENTIALS_MESSAGE, loginErrorMessage } from "../loginError";
import { LoginRequestTimeoutError, requestLogin } from "../loginRequest";
import { restoreQuestionDraft, startSessionActivity, takeSessionNotice } from "../../components/sessionRecovery";

const SAVED_USERNAME_KEY = "document.login.usernames";
const LEGACY_SAVED_USERNAME_KEY = "document.login.username";
const SAVED_PROFILES_KEY = "document.login.profiles";
type SavedProfile = { displayName: string; avatarUrl: string | null };

function accountName(account: string, profile?: SavedProfile) {
  const name = profile?.displayName.trim();
  return (name || account).split("@")[0] || "Tài khoản";
}

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [sessionNotice, setSessionNotice] = useState<ReturnType<typeof takeSessionNotice>>(null);
  const [busy, setBusy] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberUsername, setRememberUsername] = useState(false);
  const [rememberedAccounts, setRememberedAccounts] = useState<string[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<Record<string, SavedProfile>>({});
  const [usingSavedAccount, setUsingSavedAccount] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  useEffect(() => {
    const notice = takeSessionNotice(sessionStorage);
    if (notice) setSessionNotice(notice);
  }, []);

  function focusCredentials(passwordField: boolean) {
    document.getElementById(passwordField ? "login-password" : "login-username")?.focus();
  }

  function selectAccount(account: string) {
    setUsername(account); setUsingSavedAccount(Boolean(account)); setPassword("");
    setPasswordVisible(false); setCapsLockOn(false); setError("");
    if (account) setRememberUsername(true);
    requestAnimationFrame(() => focusCredentials(Boolean(account)));
  }

  function removeAccount(account: string) {
    const nextAccounts = rememberedAccounts.filter(saved => saved !== account);
    const nextProfiles = { ...savedProfiles };
    delete nextProfiles[account.toLowerCase()];
    setRememberedAccounts(nextAccounts);
    setSavedProfiles(nextProfiles);
    if (usingSavedAccount && username === account) selectAccount(nextAccounts[0] ?? "");
    else if (!nextAccounts.length) focusCredentials(false);
    try {
      localStorage.setItem(SAVED_USERNAME_KEY, JSON.stringify(nextAccounts));
      localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(nextProfiles));
      localStorage.removeItem(LEGACY_SAVED_USERNAME_KEY);
    } catch { /* Removing the account from storage is best effort. */ }
  }

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SAVED_USERNAME_KEY) ?? localStorage.getItem(LEGACY_SAVED_USERNAME_KEY);
      let parsed: unknown = [];
      try { parsed = stored ? JSON.parse(stored) as unknown : []; } catch { parsed = stored ?? []; }
      const accounts = Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string" && value.trim().length > 0) : typeof parsed === "string" ? [parsed] : [];
      const uniqueAccounts = [...new Set(accounts.map((account) => account.trim()))];
      if (uniqueAccounts.length > 0) { setRememberedAccounts(uniqueAccounts); setUsername(uniqueAccounts[0]!); setUsingSavedAccount(true); setRememberUsername(true); }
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
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await requestLogin(username.trim(), password);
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
      startSessionActivity(sessionStorage);
      // Discard an expired account's draft if a different account signs in.
      restoreQuestionDraft(sessionStorage, "", body.data.user.id);
      sessionStorage.setItem(ACCOUNT_PROFILE_STORAGE_KEY, JSON.stringify(body.data.account_profile));
      const destinations = new URLSearchParams(window.location.search).getAll("returnTo");
      window.location.href = postLoginDestination(destinations.length === 1 ? destinations[0] : undefined, body.data.user.role);
    } catch (caught) { setError(caught instanceof LoginRequestTimeoutError ? AUTH_TIMEOUT_MESSAGE : AUTH_SERVICE_MESSAGE); } finally { setBusy(false); }
  }

  return <>
    <style dangerouslySetInnerHTML={{ __html: `
      @keyframes loginFadeIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      body { margin: 0; }
      .login-wrapper { min-height: 100vh; display: grid; place-items: center; padding: 30px; color: #e2e8f0; background: radial-gradient(circle at 10% 0%, rgba(59,130,246,.16), transparent 35%), radial-gradient(circle at 100% 100%, rgba(79,70,229,.14), transparent 38%), #0f172a; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
      .login-layout { width: min(520px, 100%); animation: loginFadeIn .5s ease-out; }
      .login-card { padding: clamp(27px, 5vw, 44px); border: 1px solid var(--ws-line); border-radius: 22px; background: var(--ws-surface); box-shadow: 0 24px 56px color-mix(in srgb, var(--ws-text) 14%, transparent); }
      .login-card-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; margin-bottom: 28px; }
      .login-card h2 { margin: 0; color: #f8fafc; font-size: 1.55rem; }
      .login-card-header p { margin: 7px 0 0; color: #94a3b8; font-size: .85rem; }
      .login-home-link { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 10px; border: 1px solid #475569; border-radius: 8px; color: #bfdbfe; background: rgba(15,23,42,.42); font-size: .78rem; text-decoration: none; white-space: nowrap; transition: border-color .2s, background .2s, color .2s; }
      .login-home-link:hover { border-color: #60a5fa; color: #f8fafc; background: rgba(37,99,235,.16); }
      .caps-lock-warning { display: block; margin-top: 7px; color: #fbbf24; font-size: .75rem; }
      .login-options { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin: 3px 0 22px; padding-top: 1px; font-size: .78rem; }
      .remember-label { display: inline-flex; flex: 0 1 auto; align-items: center; gap: 8px; margin: 0; color: var(--ws-muted); cursor: pointer; }
      .remember-label input { flex: 0 0 16px; width: 16px; height: 16px; margin: 0; accent-color: #3b82f6; }
      .help-button { display: inline; flex: 0 0 auto; width: auto; max-width: 100%; min-width: 0; margin: 0 0 0 auto; padding: 3px 0; border: 0; color: #93c5fd; background: transparent !important; box-shadow: none !important; cursor: pointer; font: inherit; text-align: right; white-space: nowrap; }
      .help-button:hover:not(:disabled) { color: #dbeafe; background: transparent !important; box-shadow: none !important; text-decoration: underline; transform: none; }
      .help-panel { margin: -8px 0 18px; padding: 12px 13px; border: 1px solid #334155; border-radius: 9px; color: #cbd5e1; background: rgba(15,23,42,.62); font-size: .78rem; line-height: 1.55; }
      .help-panel strong { display: block; margin-bottom: 3px; color: #f8fafc; }
      @media (max-width: 760px) { .login-wrapper { padding: 20px 14px; }.login-card { padding: 28px 22px; }.login-card-header { align-items: flex-start; flex-wrap: wrap; } }
      @media (prefers-reduced-motion: reduce) { .login-layout { animation: none; } }
    ` }} />
    <main className="login-wrapper"><div className="login-layout">
      <section className="login-card" aria-labelledby="login-title"><div className="login-card-header"><h2 id="login-title">Đăng nhập hệ thống</h2><Link className="login-home-link" href="/"><AnimatedIcon name="arrow" direction="left" size={20} /> Trang chủ</Link></div>
        <form className="ux u403" onSubmit={login}>
          {(sessionNotice || error) && <div className="u072">
            {sessionNotice && <LoginAlert
              tone="info"
              title={sessionNotice === "idle" ? "Phiên đã đóng do không hoạt động" : "Phiên đăng nhập đã hết hạn"}
              message={sessionNotice === "idle" ? "Bạn đã được đăng xuất sau 5 phút không hoạt động. Vui lòng đăng nhập lại để tiếp tục." : "Vui lòng đăng nhập lại để tiếp tục."}
              onDismiss={() => focusCredentials(usingSavedAccount)}
            />}
            {error && <LoginAlert
              key={error}
              id="login-error"
              tone={error === AUTH_TIMEOUT_MESSAGE ? "warning" : "error"}
              title={error === AUTH_TIMEOUT_MESSAGE ? "Hệ thống phản hồi chậm" : error === INVALID_CREDENTIALS_MESSAGE ? "Thông tin đăng nhập chưa đúng" : "Không thể đăng nhập"}
              message={error}
              onDismiss={() => focusCredentials(usingSavedAccount || error === INVALID_CREDENTIALS_MESSAGE)}
            />}
          </div>}
          {rememberedAccounts.length > 0 && <LoginAccountSwitcher
            accounts={rememberedAccounts.map(id => {
              const profile = savedProfiles[id.toLowerCase()];
              return { id, name: accountName(id, profile), avatarUrl: profile?.avatarUrl };
            })}
            selectedId={usingSavedAccount ? username : undefined}
            disabled={busy}
            onSelect={selectAccount}
            onRemove={removeAccount}
          />}
          {usingSavedAccount ? <input type="hidden" name="username" value={username} autoComplete="username" /> : <div className="u403-f">
            <input className="u403-in" id="login-username" name="username" value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} minLength={3} maxLength={254} required autoComplete="username" placeholder=" " spellCheck={false} />
            <label htmlFor="login-username">Tên đăng nhập hoặc email</label>
          </div>}
          <div className={`u403-f u403-pw${error === INVALID_CREDENTIALS_MESSAGE ? " is-err is-shake" : ""}`}>
            <input className="u403-in" id="login-password" name="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} onKeyUp={(event) => setCapsLockOn(event.getModifierState("CapsLock"))} type={passwordVisible ? "text" : "password"} minLength={1} maxLength={128} required autoComplete="current-password" placeholder=" " aria-invalid={error === INVALID_CREDENTIALS_MESSAGE || undefined} aria-describedby={error === INVALID_CREDENTIALS_MESSAGE ? "login-error" : undefined} />
            <label htmlFor="login-password">Mật khẩu</label>
            <button type="button" className="u403-eye" aria-label={passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><g className="lid"><path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z" /><circle cx="10" cy="10" r="2.4" /></g><g className="lash"><path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6" /></g></svg>
            </button>
          </div>
          {capsLockOn && <small className="caps-lock-warning" role="status">Caps Lock đang bật</small>}
          <div className="login-options"><label className="remember-label"><input type="checkbox" checked={rememberUsername} onChange={(event) => setRememberUsername(event.target.checked)} /> Ghi nhớ tài khoản</label><button type="button" className="help-button" onClick={() => setHelpOpen((open) => !open)}>{helpOpen ? "Đóng hỗ trợ" : "Quên mật khẩu?"}</button></div>
          {helpOpen && <div className="help-panel" role="note"><strong>Cần đặt lại mật khẩu?</strong>Vui lòng liên hệ quản trị viên hoặc bộ phận phụ trách tài khoản nội bộ. Vì lý do bảo mật, hệ thống không gửi mật khẩu qua email.</div>}
          <button type="submit" className={`u403-go${busy ? " is-busy" : ""}`} disabled={busy} aria-busy={busy} aria-label={busy ? "Đang xác thực" : undefined}><span>Đăng nhập</span><i aria-hidden="true" /></button>
        </form>
      </section>
    </div></main>
  </>;
}
