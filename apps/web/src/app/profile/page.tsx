"use client";

import AnimatedIcon from "../../components/AnimatedIcon";

import { FormEvent, useEffect, useRef, useState } from "react";
import { DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES } from "@document-rag/contracts";
import { ACCOUNT_PROFILE_STORAGE_KEY, type AccountProfile } from "../../components/AccountIdentity";
import AdminLayout from "../../components/AdminLayout";
import ProfileDocuments from "../../components/ProfileDocuments";
import ProfileImageEditor from "../../components/ProfileImageEditor";
import UserLayout from "../../components/UserLayout";
import { canSubmitPasswordChange, generateStrongPassword, removePasswordWhitespace } from "../../components/passwordGenerator";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const emptyProfile: AccountProfile = { display_name: "Người dùng", avatar_url: null };
const configuredProfileImageMaxBytes = Number(process.env.NEXT_PUBLIC_NKS_PROFILE_IMAGE_MAX_BYTES);
const profileImageMaxBytes = Number.isSafeInteger(configuredProfileImageMaxBytes) && configuredProfileImageMaxBytes > 0 ? configuredProfileImageMaxBytes : DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES;

export default function ProfilePage() {
  const [dirty, setDirty] = useState(false);
  const [profile, setProfile] = useState<AccountProfile>(emptyProfile);
  const [role, setRole] = useState<"ADMIN" | "USER">("USER");
  const [authSource, setAuthSource] = useState<"LOCAL" | "NKS">("LOCAL");
  const [avatarData, setAvatarData] = useState("");
  const [visible, setVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [passwordLength, setPasswordLength] = useState(16);
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [passwordWasGenerated, setPasswordWasGenerated] = useState(false);
  const [avatarPanelOpen, setAvatarPanelOpen] = useState(false);
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false);
  const currentPasswordRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const stored = readStoredProfile();
    if (stored) setProfile(stored);
    const token = sessionStorage.getItem("access_token");
    if (!token) return;
    void fetch(`${apiBase}/auth/me`, { headers: { authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((body: { data?: { role?: string; auth_source?: string } }) => {
        if (body.data?.role === "ADMIN") setRole("ADMIN");
        if (body.data?.auth_source === "NKS") {
          setAuthSource("NKS");
          return requestProfile("/auth/profile", "GET").then((next) => {
            if (next) { setProfile(next); storeHeaderProfile(next); }
          });
        }
      }).catch(() => setError("Không thể tải hồ sơ hiện tại."));
  }, []);

  async function submitInfo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await mutate("/auth/profile", Object.fromEntries(new FormData(event.currentTarget).entries()), "Đã cập nhật thông tin hồ sơ.");
      setDirty(false);
    } catch { /* mutate displays the error */ }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (currentPassword.trim() !== currentPassword || removePasswordWhitespace(newPassword) !== newPassword || removePasswordWhitespace(passwordConfirmation) !== passwordConfirmation) {
      setError("Hãy kiểm tra khoảng trắng ở đầu hoặc cuối mật khẩu hiện tại và bỏ khoảng trắng trong mật khẩu mới.");
      return;
    }
    const normalizedCurrent = currentPassword;
    const normalizedNew = removePasswordWhitespace(newPassword);
    const normalizedConfirmation = removePasswordWhitespace(passwordConfirmation);
    if (!normalizedCurrent) { setError("Vui lòng nhập mật khẩu hiện tại."); return; }
    if (normalizedNew.length < 6) { setError("Mật khẩu mới phải có ít nhất 6 ký tự sau khi loại khoảng trắng."); return; }
    if (normalizedNew !== normalizedConfirmation) { setError("Xác nhận mật khẩu không khớp."); return; }
    if (!canSubmitPasswordChange(passwordWasGenerated, passwordCopied)) { setError("Vui lòng sao chép mật khẩu tự tạo trước khi đổi mật khẩu."); return; }
    setBusy(true); clearFeedback();
    try {
      await requestProfile("/auth/profile/password", "PATCH", { old_password: normalizedCurrent, password: normalizedNew, password_confirmation: normalizedConfirmation });
      setCurrentPassword(""); setNewPassword(""); setPasswordConfirmation(""); setPasswordCopied(false); setPasswordWasGenerated(false);
      setPasswordPanelOpen(false);
      setMessage("Đã đổi mật khẩu. Vui lòng đăng nhập lại để tiếp tục.");
      sessionStorage.removeItem("access_token"); sessionStorage.removeItem(ACCOUNT_PROFILE_STORAGE_KEY);
    } catch (reason) { setError(errorMessage(reason)); } finally { setBusy(false); }
  }

  async function submitAvatar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!avatarData) { setError("Vui lòng chọn và chỉnh ảnh đại diện."); return; }
    try {
      await mutate("/auth/profile/avatar", { avatar: avatarData }, "Đã cập nhật ảnh đại diện.");
      setAvatarData("");
      setAvatarPanelOpen(false);
    } catch { /* mutate displays the error */ }
  }

  async function mutate(path: string, values: Record<string, FormDataEntryValue | null>, success: string) {
    setBusy(true); clearFeedback();
    try {
      const next = await requestProfile(path, "PATCH", stringEntries(values));
      if (next) { setProfile(next); storeHeaderProfile(next); }
      setMessage(success);
    } catch (reason) { setError(errorMessage(reason)); throw reason; } finally { setBusy(false); }
  }

  function clearFeedback() { setMessage(""); setError(""); }

  function generatePassword() {
    const generated = generateStrongPassword(passwordLength);
    setNewPassword(generated); setPasswordConfirmation(generated); setPasswordCopied(false); setPasswordWasGenerated(true); clearFeedback();
    requestAnimationFrame(() => newPasswordRef.current?.focus());
  }

  async function copyPassword() {
    if (!newPassword) { setError("Hãy tạo hoặc nhập mật khẩu mới trước khi copy."); return; }
    try {
      await navigator.clipboard.writeText(newPassword);
      setPasswordCopied(true); setMessage("Đã sao chép mật khẩu mới."); setError("");
    } catch {
      newPasswordRef.current?.select();
      const copied = document.execCommand("copy");
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.setSelectionRange(0, 0);
      setPasswordCopied(copied);
      if (copied) { setMessage("Đã sao chép mật khẩu mới."); setError(""); }
      else { setMessage(""); setError("Không thể copy tự động. Hãy chọn và sao chép mật khẩu thủ công."); }
    }
  }

  function showPasswordForm() {
    setVisible(false);
    clearFeedback();
    setPasswordPanelOpen(true);
    requestAnimationFrame(() => currentPasswordRef.current?.focus());
  }

  function closePasswordPanel() {
    setPasswordPanelOpen(false); setCurrentPassword(""); setNewPassword(""); setPasswordConfirmation(""); setPasswordCopied(false); setPasswordWasGenerated(false); clearFeedback();
  }

  function closeAvatarPanel() {
    setAvatarPanelOpen(false); setAvatarData(""); clearFeedback();
  }

  const content = <div className="account-profile-page">
    <ProfileDocuments apiBase={apiBase} admin={role === "ADMIN"} />
    <section className="account-profile-card">
      <div className="account-profile-hero">
        <div className="account-profile-avatar">
          {profile.avatar_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={profile.avatar_url} alt={`Ảnh đại diện của ${profile.display_name}`} referrerPolicy="no-referrer" />
            : <span aria-hidden="true">{profile.display_name.charAt(0).toLocaleUpperCase("vi") || "U"}</span>}
          {authSource === "NKS" && <button type="button" className="account-profile-avatar-action" aria-label="Đổi ảnh đại diện" onClick={() => { clearFeedback(); setAvatarPanelOpen(true); }}><AnimatedIcon name="user" size={20} /></button>}
        </div>
        <div className="account-profile-summary"><h3>{profile.display_name}</h3>{authSource === "NKS" && <button type="button" className="account-profile-password-action" onClick={showPasswordForm}>Đổi mật khẩu</button>}</div>
      </div>
      {authSource === "NKS" && <dl>
        <ProfileValue label="Email" value={profile.email} />
        <ProfileValue label="Điện thoại" value={profile.phone} />
        <ProfileValue label="Ngày sinh" value={dateInputValue(profile.dob).split("-").reverse().join("/") || profile.dob} />
        <ProfileValue label="Nơi sinh" value={profile.pob} />
      </dl>}
      {message && <p className="success" aria-live="polite">{message}</p>}
      {error && <p className="error" aria-live="assertive">{error}</p>}
    </section>

    {authSource === "NKS" && <>
      <div className="account-profile-forms">
        <form key={`info-${profile.display_name}-${profile.phone ?? ""}`} onSubmit={submitInfo} onChange={event => {
          setDirty(Array.from(event.currentTarget.elements).some(field =>
            field instanceof HTMLInputElement && field.type === "radio" ? field.checked !== field.defaultChecked
            : (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.value !== field.defaultValue));
        }}><div className="account-profile-form-heading"><h3>Thông tin cá nhân</h3><button type="submit" disabled={busy || !dirty}>Lưu thông tin</button></div><div className="account-profile-form-grid">
          <label>Họ<input name="firstname" defaultValue={profile.firstname ?? ""} maxLength={100} /></label><label>Tên<input name="lastname" defaultValue={profile.lastname ?? ""} maxLength={100} /></label>
          <label>Điện thoại<input name="phone" defaultValue={profile.phone ?? ""} maxLength={30} /></label><fieldset className="account-profile-gender"><legend>Giới tính</legend><label><input name="gender" type="radio" value="0" defaultChecked={isGender(profile.gender, "male")} /> Nam</label><label><input name="gender" type="radio" value="1" defaultChecked={isGender(profile.gender, "female")} /> Nữ</label></fieldset>
          <label>Ngày sinh<input name="dob" type="date" defaultValue={dateInputValue(profile.dob)} maxLength={30} /></label><label>Nơi sinh<input name="pob" defaultValue={profile.pob ?? ""} maxLength={300} /></label>
          <label className="account-profile-wide">Giới thiệu<textarea name="intro" defaultValue={profile.intro ?? ""} rows={3} maxLength={2000} /></label>
        </div></form>

      </div>

      {avatarPanelOpen && <div className="account-profile-action-backdrop">
        <form className="account-profile-action-dialog account-profile-avatar-dialog" onSubmit={submitAvatar} role="dialog" aria-modal="true" aria-label="Cập nhật ảnh đại diện">
          <div className="account-profile-action-heading"><button type="button" className="account-profile-action-close" onClick={closeAvatarPanel} aria-label="Đóng cửa sổ đổi ảnh đại diện"><AnimatedIcon name="close" size={20} /></button></div>
          <ProfileImageEditor label="ảnh đại diện" hideLabel aspectRatio={1} outputWidth={512} shape="circle" currentUrl={profile.avatar_url} value={avatarData} onChange={setAvatarData} />
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={busy || !avatarData}>Cập nhật avatar</button>
        </form>
      </div>}

      {passwordPanelOpen && <div className="account-profile-action-backdrop">
        <form className="account-profile-action-dialog password-change-form" onSubmit={submitPassword} role="dialog" aria-modal="true" aria-labelledby="password-dialog-title">
          <div className="account-profile-action-heading"><h3 id="password-dialog-title">Đổi mật khẩu</h3><button type="button" className="account-profile-action-close" onClick={closePasswordPanel} aria-label="Đóng cửa sổ đổi mật khẩu"><AnimatedIcon name="close" size={20} /></button></div>
          <p className="form-help">Mật khẩu mới cần 6–128 ký tự và không chứa khoảng trắng.</p>
          <label>Mật khẩu hiện tại<input ref={currentPasswordRef} name="old_password" type="password" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
          <label className="password-length-control"><span>Độ dài mật khẩu tự tạo: <strong>{passwordLength} ký tự</strong></span><input type="range" min="8" max="32" step="1" value={passwordLength} onChange={(event) => setPasswordLength(Number(event.target.value))} /></label>
          <label>Mật khẩu mới<input ref={newPasswordRef} name="password" type={visible ? "text" : "password"} autoComplete="new-password" required minLength={6} maxLength={128} value={newPassword} onChange={(event) => { setNewPassword(event.target.value); setPasswordCopied(false); setPasswordWasGenerated(false); }} /></label>
          <button type="button" onClick={() => setVisible(!visible)}>{visible ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}</button>
          {passwordConfirmation && <small role="status">{passwordConfirmation === newPassword ? "Mật khẩu khớp" : "Mật khẩu chưa khớp"}</small>}
          <label>Xác nhận mật khẩu<input name="password_confirmation" type={visible ? "text" : "password"} autoComplete="new-password" required minLength={6} maxLength={128} value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="password-actions"><button type="button" className="secondary-button" onClick={generatePassword}>{passwordWasGenerated ? "Tạo lại mật khẩu" : "Tạo mật khẩu"}</button><button type="button" className="secondary-button" onClick={() => void copyPassword()} disabled={!newPassword}>{passwordCopied ? "Đã sao chép" : "Sao chép mật khẩu"}</button><button type="submit" disabled={busy || !canSubmitPasswordChange(passwordWasGenerated, passwordCopied)} title={passwordWasGenerated && !passwordCopied ? "Hãy sao chép mật khẩu tự tạo trước" : undefined}>Đổi mật khẩu</button></div>
        </form>
      </div>}

    </>}
  </div>;

  return role === "ADMIN" ? <AdminLayout title="Hồ sơ" activePath="/profile">{content}</AdminLayout> : <UserLayout title="Hồ sơ" activePath="/profile">{content}</UserLayout>;
}

function ProfileValue({ label, value, wide = false }: { label: string; value?: string | null; wide?: boolean }) {
  return <div className={wide ? "account-profile-wide" : undefined}><dt>{label}</dt><dd>{value || "Chưa cập nhật"}</dd></div>;
}

async function requestProfile(path: string, method: "GET" | "PATCH", body?: Record<string, string>): Promise<AccountProfile | undefined> {
  const token = sessionStorage.getItem("access_token");
  const response = await fetch(`${apiBase}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (response.status === 204) return undefined;
  const payload = await response.json().catch(() => null) as { data?: AccountProfile; error?: { message?: string } } | null;
  if (!response.ok || !payload?.data) throw new Error(payload?.error?.message ?? "Không thể cập nhật hồ sơ NKS.");
  return sanitizeProfile(payload.data);
}

function sanitizeProfile(value: AccountProfile): AccountProfile {
  const result: AccountProfile = { display_name: typeof value.display_name === "string" && value.display_name.trim() ? value.display_name.trim() : emptyProfile.display_name, avatar_url: safeHttpUrl(value.avatar_url) };
  for (const key of ["firstname", "lastname", "email", "phone", "intro", "gender", "dob", "pob"] as const) {
    const field = value[key]; if (typeof field === "string" && field.trim()) result[key] = field.trim();
  }
  return result;
}

function storeHeaderProfile(profile: AccountProfile) {
  sessionStorage.setItem(ACCOUNT_PROFILE_STORAGE_KEY, JSON.stringify({ display_name: profile.display_name, avatar_url: profile.avatar_url }));
  window.dispatchEvent(new Event("account-profile-updated"));
}

function readStoredProfile(): AccountProfile | null {
  try {
    const stored = sessionStorage.getItem(ACCOUNT_PROFILE_STORAGE_KEY); if (!stored) return null;
    const value = JSON.parse(stored) as Partial<AccountProfile>;
    return { display_name: typeof value.display_name === "string" && value.display_name.trim() ? value.display_name.trim() : emptyProfile.display_name, avatar_url: safeHttpUrl(value.avatar_url) };
  } catch { return null; }
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try { const parsed = new URL(value); return ["http:", "https:"].includes(parsed.protocol) ? parsed.toString() : null; } catch { return null; }
}

function dateInputValue(value?: string | null): string { return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/u.test(value) ? value.slice(0, 10) : ""; }
function isGender(value: string | null | undefined, expected: "male" | "female"): boolean {
  const normalized = value?.trim().toLocaleLowerCase("vi");
  return expected === "male" ? normalized === "0" || normalized === "male" || normalized === "nam" : normalized === "1" || normalized === "female" || normalized === "nữ" || normalized === "nu";
}
function stringEntries(values: Record<string, FormDataEntryValue | null>): Record<string, string> { return Object.fromEntries(Object.entries(values).filter((entry): entry is [string, string] => typeof entry[1] === "string")); }
function errorMessage(reason: unknown): string { return reason instanceof Error && reason.message ? reason.message : "Không thể cập nhật hồ sơ NKS."; }
