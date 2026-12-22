// Lucian UX/UI Prompt #403 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#403
"use client";
import Link from "next/link";
import ThemeControl from "../../components/ThemeControl";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "../../components/WorkspaceFormDialog";
import { KnowledgeMark } from "../../components/KnowledgeHubBrand";
import "./lucian-login-feedback.css";
import "./login.css";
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

  return <main className="hub-login">
    <div className="sign-in-stack">
      <nav aria-label="Điều hướng đăng nhập"><Link href="/"><AnimatedIcon name="arrow" direction="left" size={18}/>Trang chủ</Link><ThemeControl/></nav>
      <section aria-labelledby="login-title">
        <div className="login-identity"><KnowledgeMark/>AI Knowledge Hub</div>
        <h1 id="login-title">Chào mừng trở lại</h1>
        <p>Đăng nhập để truy cập kho tri thức nội bộ.</p>
        <form onSubmit={login} aria-busy={busy}>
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
          {usingSavedAccount ? <input type="hidden" name="username" value={username} autoComplete="username" /> : <div className="sign-in-field"><label htmlFor="login-username">Email hoặc tên đăng nhập</label>
            <input id="login-username" name="username" value={username} onChange={(event) => { setUsername(event.target.value); setError(""); }} minLength={3} maxLength={254} required autoComplete="username" placeholder=" " spellCheck={false} />
          </div>}
          <div className="sign-in-field"><label htmlFor="login-password">Mật khẩu</label>
            <input id="login-password" name="password" value={password} onChange={(event) => { setPassword(event.target.value); setError(""); }} onKeyUp={(event) => setCapsLockOn(event.getModifierState("CapsLock"))} type={passwordVisible ? "text" : "password"} minLength={1} maxLength={128} required autoComplete="current-password" placeholder=" " aria-invalid={error === INVALID_CREDENTIALS_MESSAGE || undefined} aria-describedby={error === INVALID_CREDENTIALS_MESSAGE ? "login-error" : undefined} />
            <button type="button" aria-label={passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>{passwordVisible && <path d="M3 3L21 21"/>}</svg>
            </button>
          </div>
          {capsLockOn && <small className="caps-lock-warning" role="status">Caps Lock đang bật</small>}
          <div className="login-options">
            <label><input type="checkbox" checked={rememberUsername} onChange={event => setRememberUsername(event.target.checked)} /> Ghi nhớ tài khoản</label>
            <button type="button" aria-expanded={helpOpen} onClick={() => setHelpOpen(true)}>Quên mật khẩu?</button>
          </div>
          <button type="submit" className="login-submit" disabled={busy} aria-busy={busy}>{busy ? "Đang xác thực…" : "Đăng nhập"}</button>
        </form>
      </section>
    </div>
    {helpOpen && <WorkspaceFormDialog titleId="help-title" onClose={() => setHelpOpen(false)}>
      <section className="hub-confirm"><WorkspaceDialogHeader titleId="help-title" onClose={() => setHelpOpen(false)}>Quên mật khẩu?</WorkspaceDialogHeader>
        <p>Hãy liên hệ quản trị viên hoặc bộ phận phụ trách tài khoản nội bộ để đặt lại mật khẩu. Hệ thống không gửi mật khẩu qua email.</p>
      </section>
    </WorkspaceFormDialog>}
  </main>;
}
