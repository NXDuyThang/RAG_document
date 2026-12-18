"use client";

import { useEffect, useState } from "react";

import { ACCOUNT_PROFILE_STORAGE_KEY } from "./sessionRecovery";
export { ACCOUNT_PROFILE_STORAGE_KEY } from "./sessionRecovery";

export interface AccountProfile {
  display_name: string;
  avatar_url: string | null;
  firstname?: string | null;
  lastname?: string | null;
  email?: string | null;
  phone?: string | null;
  intro?: string | null;
  gender?: string | null;
  dob?: string | null;
  pob?: string | null;
  id_number?: string | null;
  id_date?: string | null;
  id_place?: string | null;
  cccd_front_url?: string | null;
  cccd_back_url?: string | null;
}

export function clearAccountProfile() {
  sessionStorage.removeItem(ACCOUNT_PROFILE_STORAGE_KEY);
}

export default function AccountIdentity({ fallbackName, fallbackInitial }: { fallbackName: string; fallbackInitial: string }) {
  const [profile, setProfile] = useState<AccountProfile>({ display_name: fallbackName, avatar_url: null });
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const load = () => {
      try {
        const stored = sessionStorage.getItem(ACCOUNT_PROFILE_STORAGE_KEY);
        if (!stored) return;
        const parsed = JSON.parse(stored) as Partial<AccountProfile>;
        setProfile({ display_name: typeof parsed.display_name === "string" && parsed.display_name.trim() ? parsed.display_name.trim() : fallbackName, avatar_url: typeof parsed.avatar_url === "string" && /^https?:\/\//i.test(parsed.avatar_url) ? parsed.avatar_url : null });
        setAvatarFailed(false);
      } catch { clearAccountProfile(); }
    };
    load(); window.addEventListener("account-profile-updated", load);
    return () => window.removeEventListener("account-profile-updated", load);
  }, [fallbackName]);

  const initial = profile.display_name.charAt(0).toLocaleUpperCase("vi") || fallbackInitial;
  return (
    <a href="/profile" title="Xem hồ sơ" aria-label={`Xem hồ sơ: ${profile.display_name}`} style={{ color: "var(--ws-text, white)", display: "flex", alignItems: "center", gap: "8px", fontWeight: 500, textDecoration: "none" }}>
      {profile.avatar_url && !avatarFailed
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} style={{ width: "32px", height: "32px", borderRadius: "50%", objectFit: "cover", background: "#475569" }} />
        : <div aria-hidden="true" style={{ width: "32px", height: "32px", borderRadius: "50%", background: "#475569", color: "white", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "14px" }}>{initial}</div>}
      <span>{profile.display_name}</span>
    </a>
  );
}
