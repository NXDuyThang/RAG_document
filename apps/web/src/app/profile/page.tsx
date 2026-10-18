"use client";

import AnimatedIcon from "../../components/AnimatedIcon";

import { FormEvent, useEffect, useRef, useState } from "react";
import { DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES } from "@document-rag/contracts";
import { ACCOUNT_PROFILE_STORAGE_KEY, type AccountProfile } from "../../components/AccountIdentity";
import AdminLayout from "../../components/AdminLayout";
import ProfileImageEditor from "../../components/ProfileImageEditor";
import ProfileImageUpload from "../../components/ProfileImageUpload";
import UserLayout from "../../components/UserLayout";
import { canSubmitPasswordChange, generateStrongPassword, removePasswordWhitespace } from "../../components/passwordGenerator";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const emptyProfile: AccountProfile = { display_name: "Người dùng", avatar_url: null };
const configuredProfileImageMaxBytes = Number(process.env.NEXT_PUBLIC_NKS_PROFILE_IMAGE_MAX_BYTES);
const profileImageMaxBytes = Number.isSafeInteger(configuredProfileImageMaxBytes) && configuredProfileImageMaxBytes > 0 ? configuredProfileImageMaxBytes : DEFAULT_NKS_PROFILE_IMAGE_MAX_BYTES;

export default function ProfilePage() {
  const [profile, setProfile] = useState<AccountProfile>(emptyProfile);
  const [role, setRole] = useState<"ADMIN" | "USER">("USER");
  const [authSource, setAuthSource] = useState<"LOCAL" | "NKS">("LOCAL");
  const [avatarData, setAvatarData] = useState("");
  const [cccdFrontFile, setCccdFrontFile] = useState<File | null>(null);
  const [cccdBackFile, setCccdBackFile] = useState<File | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [passwordLength, setPasswordLength] = useState(16);
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [passwordWasGenerated, setPasswordWasGenerated] = useState(false);
  const [avatarPanelOpen, setAvatarPanelOpen] = useState(false);
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false);
  const [cccdPanelOpen, setCccdPanelOpen] = useState(false);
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
    } catch { /* mutate displays the error */ }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedCurrent = currentPassword.trim();
    const normalizedNew = removePasswordWhitespace(newPassword);
    const normalizedConfirmation = removePasswordWhitespace(passwordConfirmation);
    if (!normalizedCurrent) { setError("Vui lòng nhập mật khẩu hiện tại."); return; }
    if (normalizedNew.length < 6) { setError("Mật khẩu mới phải có ít nhất 6 ký tự sau khi loại khoảng trắng."); return; }
    if (normalizedNew !== normalizedConfirmation) { setError("Xác nhận mật khẩu không khớp."); return; }
    if (!canSubmitPasswordChange(passwordWasGenerated, passwordCopied)) { setError("Vui lòng copy mật khẩu tự tạo trước khi đổi mật khẩu."); return; }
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

  async function submitCccd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cccdFrontFile || !cccdBackFile) { setError("Vui lòng chọn đủ ảnh mặt trước và mặt sau CCCD."); return; }
    const data = new FormData(event.currentTarget);
    setBusy(true); clearFeedback();
    try {
      const [front, back] = await Promise.all([readFileAsDataUrl(cccdFrontFile), readFileAsDataUrl(cccdBackFile)]);
      const next = await requestProfile("/auth/profile/cccd", "PATCH", stringEntries({ front, back, number: data.get("number"), date: data.get("date"), place: data.get("place") }));
      if (next) { setProfile(next); storeHeaderProfile(next); }
      setCccdFrontFile(null); setCccdBackFile(null); setCccdPanelOpen(false); setMessage("Đã cập nhật CCCD.");
    } catch (reason) { setError(errorMessage(reason)); } finally { setBusy(false); }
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
      setPasswordCopied(true); setMessage("Đã copy mật khẩu mới."); setError("");
    } catch {
      newPasswordRef.current?.select();
      const copied = document.execCommand("copy");
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.setSelectionRange(0, 0);
      setPasswordCopied(copied);
      if (copied) { setMessage("Đã copy mật khẩu mới."); setError(""); }
      else { setMessage(""); setError("Không thể copy tự động. Hãy chọn và copy mật khẩu thủ công."); }
    }
  }

  function showPasswordForm() {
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

  function closeCccdPanel() {
    setCccdPanelOpen(false); setCccdFrontFile(null); setCccdBackFile(null); clearFeedback();
  }

  const content = <div className="account-profile-page">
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
        <ProfileValue label="Ngày sinh" value={profile.dob} />
        <ProfileValue label="Nơi sinh" value={profile.pob} />
      </dl>}
      {message && <p className="success" aria-live="polite">{message}</p>}
      {error && <p className="error" aria-live="assertive">{error}</p>}
    </section>

    {authSource === "NKS" && <>
      <section className="account-profile-card identity-document-card">
        <div className="identity-document-heading"><div><h3>Căn cước công dân</h3><p>Thông tin hiện tại được lấy trực tiếp từ hồ sơ NKS.</p></div><button type="button" onClick={() => { clearFeedback(); setCccdPanelOpen(true); }}>Thay đổi thông tin CCCD</button></div>
        <dl>
          <ProfileValue label="Số CCCD" value={profile.id_number} />
          <ProfileValue label="Ngày cấp" value={profile.id_date} />
          <ProfileValue label="Nơi cấp" value={profile.id_place} wide />
        </dl>
        <div className="identity-document-images">
          <IdentityImage label="Mặt trước" url={profile.cccd_front_url} />
          <IdentityImage label="Mặt sau" url={profile.cccd_back_url} />
        </div>
      </section>

      <div className="account-profile-forms">
        <form key={`info-${profile.display_name}-${profile.phone ?? ""}`} onSubmit={submitInfo}><div className="account-profile-form-heading"><h3>Thông tin cá nhân</h3><button type="submit" disabled={busy}>Lưu thông tin</button></div><div className="account-profile-form-grid">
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
          <p className="form-help">Khoảng trắng trong mật khẩu mới được tự động loại bỏ.</p>
          <label>Mật khẩu hiện tại<input ref={currentPasswordRef} name="old_password" type="password" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} onBlur={() => setCurrentPassword((value) => value.trim())} /></label>
          <label className="password-length-control"><span>Độ dài mật khẩu tự tạo: <strong>{passwordLength} ký tự</strong></span><input type="range" min="8" max="32" step="1" value={passwordLength} onChange={(event) => setPasswordLength(Number(event.target.value))} /></label>
          <label>Mật khẩu mới<input ref={newPasswordRef} name="password" type="text" autoComplete="new-password" required minLength={6} maxLength={128} value={newPassword} onChange={(event) => { setNewPassword(removePasswordWhitespace(event.target.value)); setPasswordCopied(false); setPasswordWasGenerated(false); }} /></label>
          <label>Xác nhận mật khẩu<input name="password_confirmation" type="password" autoComplete="new-password" required minLength={6} maxLength={128} value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(removePasswordWhitespace(event.target.value))} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="password-actions"><button type="button" className="secondary-button" onClick={generatePassword}>{passwordWasGenerated ? "Tạo lại mật khẩu" : "Tạo mật khẩu"}</button><button type="button" className="secondary-button" onClick={() => void copyPassword()} disabled={!newPassword}>{passwordCopied ? "Đã copy" : "Copy mật khẩu"}</button><button type="submit" disabled={busy || !canSubmitPasswordChange(passwordWasGenerated, passwordCopied)} title={passwordWasGenerated && !passwordCopied ? "Hãy copy mật khẩu tự tạo trước" : undefined}>Đổi mật khẩu</button></div>
        </form>
      </div>}

      {cccdPanelOpen && <div className="account-profile-action-backdrop">
        <form className="account-profile-action-dialog account-profile-cccd-dialog" onSubmit={submitCccd} role="dialog" aria-modal="true" aria-labelledby="cccd-dialog-title">
          <div className="account-profile-action-heading"><h3 id="cccd-dialog-title">Thay đổi thông tin căn cước công dân</h3><button type="button" className="account-profile-action-close" onClick={closeCccdPanel} aria-label="Đóng cửa sổ cập nhật căn cước công dân"><AnimatedIcon name="close" size={20} /></button></div>
          <p className="form-help">Chọn ảnh gốc mặt trước và mặt sau. Ảnh chỉ được chuyển đổi để gửi sau khi bạn bấm cập nhật.</p>
          <div className="identity-document-editors">
            <ProfileImageUpload label="CCCD mặt trước" currentUrl={profile.cccd_front_url} value={cccdFrontFile} maxBytes={profileImageMaxBytes} onChange={(value) => { setCccdFrontFile(value); clearFeedback(); }} />
            <ProfileImageUpload label="CCCD mặt sau" currentUrl={profile.cccd_back_url} value={cccdBackFile} maxBytes={profileImageMaxBytes} onChange={(value) => { setCccdBackFile(value); clearFeedback(); }} />
          </div>
          <div className="account-profile-form-grid">
            <label>Số CCCD<input name="number" defaultValue={profile.id_number ?? ""} maxLength={50} /></label><label>Ngày cấp<input name="date" type="date" defaultValue={dateInputValue(profile.id_date)} maxLength={30} /></label><label className="account-profile-wide">Nơi cấp<input name="place" defaultValue={profile.id_place ?? ""} maxLength={300} /></label>
          </div>
          {error && <p className="error account-profile-form-feedback" role="alert">{error}</p>}
          <button type="submit" disabled={busy || !cccdFrontFile || !cccdBackFile}>{busy ? "Đang cập nhật..." : "Cập nhật CCCD"}</button>
        </form>
      </div>}
    </>}
  </div>;

  return role === "ADMIN" ? <AdminLayout title="Hồ sơ" activePath="/profile">{content}</AdminLayout> : <UserLayout title="Hồ sơ" activePath="/profile">{content}</UserLayout>;
}

function ProfileValue({ label, value, wide = false }: { label: string; value?: string | null; wide?: boolean }) {
  return <div className={wide ? "account-profile-wide" : undefined}><dt>{label}</dt><dd>{value || "Chưa cập nhật"}</dd></div>;
}

function IdentityImage({ label, url }: { label: string; url?: string | null }) {
  return <figure><figcaption>{label}</figcaption><div>{url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={url} alt={`CCCD ${label.toLocaleLowerCase("vi")}`} referrerPolicy="no-referrer" loading="lazy" />
    : <span>Chưa có ảnh</span>}</div></figure>;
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
  for (const key of ["firstname", "lastname", "email", "phone", "intro", "gender", "dob", "pob", "id_number", "id_date", "id_place"] as const) {
    const field = value[key]; if (typeof field === "string" && field.trim()) result[key] = field.trim();
  }
  result.cccd_front_url = safeHttpUrl(value.cccd_front_url);
  result.cccd_back_url = safeHttpUrl(value.cccd_back_url);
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
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Không thể đọc ảnh CCCD đã chọn."));
    reader.onerror = () => reject(new Error("Không thể đọc ảnh CCCD đã chọn."));
    reader.onabort = () => reject(new Error("Đã hủy đọc ảnh CCCD."));
    reader.readAsDataURL(file);
  });
}
