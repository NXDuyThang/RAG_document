"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

type ExpiryOption = "NONE" | "1" | "7" | "30" | "CUSTOM";

interface ShareStatus {
  active: boolean;
  can_manage: boolean;
  short_code: string | null;
  allow_download: boolean;
  expires_at: string | null;
  created_at: string | null;
}

export default function DocumentShareDialog({ apiBase, documentId, token, canCreatePublic }: { apiBase: string; documentId: string; token: string; canCreatePublic: boolean }) {
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<"INTERNAL" | "PUBLIC">("INTERNAL");
  const [status, setStatus] = useState<ShareStatus>({ active: false, can_manage: true, short_code: null, allow_download: false, expires_at: null, created_at: null });
  const [allowDownload, setAllowDownload] = useState(false);
  const [expiry, setExpiry] = useState<ExpiryOption>("NONE");
  const [customExpiry, setCustomExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const internalUrl = typeof window === "undefined" ? `/documents/${documentId}` : `${window.location.origin}/documents/${documentId}`;
  const publicUrl = status.short_code && typeof window !== "undefined" ? `${window.location.origin}/s/${status.short_code}` : "";
  const shareUrl = audience === "PUBLIC" ? publicUrl : internalUrl;

  useEffect(() => {
    if (!open || !canCreatePublic) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/documents/${documentId}/public-share`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Không thể tải trạng thái chia sẻ.");
        const body = await response.json() as { data: ShareStatus };
        setStatus(body.data);
        setAllowDownload(body.data.allow_download);
        if (body.data.expires_at) { setExpiry("CUSTOM"); setCustomExpiry(body.data.expires_at.slice(0, 10)); }
      })
      .catch((reason) => { if (reason?.name !== "AbortError") setError(reason.message); });
    return () => controller.abort();
  }, [apiBase, canCreatePublic, documentId, open, token]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) setOpen(false); };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", closeOnEscape); };
  }, [busy, open]);

  const expiresAt = useMemo(() => {
    if (expiry === "NONE") return undefined;
    if (expiry === "CUSTOM") return customExpiry ? new Date(`${customExpiry}T23:59:59`).toISOString() : undefined;
    return new Date(Date.now() + Number(expiry) * 86_400_000).toISOString();
  }, [customExpiry, expiry]);

  async function savePublicShare() {
    if (expiry === "CUSTOM" && !customExpiry) { setError("Hãy chọn ngày hết hạn."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`${apiBase}/documents/${documentId}/public-share`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ allow_download: allowDownload, ...(expiresAt ? { expires_at: expiresAt } : {}) }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error?.message ?? "Không thể tạo liên kết.");
      setStatus({ active: true, can_manage: true, ...body.data });
      setMessage(status.active ? "Đã cập nhật cài đặt chia sẻ." : "Đã tạo liên kết chia sẻ.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không thể tạo liên kết."); }
    finally { setBusy(false); }
  }

  async function copy() {
    if (!shareUrl) { setError("Hãy tạo liên kết trước khi sao chép."); return; }
    try { await navigator.clipboard.writeText(shareUrl); setMessage("Đã sao chép liên kết"); }
    catch { setError("Không thể sao chép tự động. Hãy chọn và sao chép liên kết bên dưới."); }
  }

  async function revoke() {
    if (!window.confirm("Ngừng chia sẻ tài liệu?\nNhững người đang có liên kết này sẽ không thể truy cập nữa.")) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${apiBase}/documents/${documentId}/public-share`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Không thể ngừng chia sẻ.");
      setStatus({ active: false, can_manage: true, short_code: null, allow_download: false, expires_at: null, created_at: null });
      setMessage("Đã ngừng chia sẻ tài liệu.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Không thể ngừng chia sẻ."); }
    finally { setBusy(false); }
  }

  return <>
    <button type="button" className="btn-secondary" onClick={() => { setOpen(true); setMessage(""); setError(""); }}>Chia sẻ</button>
    {open && createPortal(<div className="share-dialog-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <section className="share-dialog-modal share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title">
        <div className="share-dialog-heading"><h3 id="share-dialog-title">Chia sẻ tài liệu</h3><button type="button" className="share-dialog-close" onClick={() => setOpen(false)} disabled={busy} aria-label="Đóng cửa sổ chia sẻ">×</button></div>
        <fieldset><legend>Ai có thể xem?</legend>
          <label><input type="radio" name="share-audience" checked={audience === "INTERNAL"} onChange={() => setAudience("INTERNAL")} /> Chỉ người trong hệ thống</label>
          <label><input type="radio" name="share-audience" checked={audience === "PUBLIC"} disabled={!canCreatePublic} onChange={() => setAudience("PUBLIC")} /> Người có liên kết</label>
          {!canCreatePublic && <small>Chỉ tài liệu đã sẵn sàng mới có thể phát hành liên kết công khai.</small>}
        </fieldset>
        <p><strong>Quyền:</strong> Chỉ xem</p>
        {audience === "INTERNAL" ? <p className="share-dialog-note">Liên kết yêu cầu đăng nhập và vẫn tuân thủ quyền hiện tại của tài liệu.</p> : status.active && !status.can_manage ? <p className="share-dialog-note">Liên kết công khai đã được tài khoản khác phát hành. Bạn có thể sao chép nhưng không thể thay đổi cài đặt hoặc thu hồi.</p> : <>
          <label className="share-checkbox"><input type="checkbox" checked={allowDownload} onChange={(event) => setAllowDownload(event.target.checked)} /> Cho phép tải xuống</label>
          <label>Hết hạn<select value={expiry} onChange={(event) => setExpiry(event.target.value as ExpiryOption)}><option value="NONE">Không hết hạn</option><option value="1">1 ngày</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="CUSTOM">Ngày tùy chọn</option></select></label>
          {expiry === "CUSTOM" && <label>Ngày hết hạn<input type="date" min={new Date().toISOString().slice(0, 10)} value={customExpiry} onChange={(event) => setCustomExpiry(event.target.value)} /></label>}
          <button type="button" className="btn-submit" disabled={busy} onClick={() => void savePublicShare()}>{status.active ? "Lưu cài đặt" : "Tạo liên kết"}</button>
        </>}
        <label>Liên kết<input value={shareUrl} readOnly placeholder={audience === "PUBLIC" ? "Tạo liên kết để hiển thị URL" : undefined} onFocus={(event) => event.currentTarget.select()} /></label>
        {message && <p className="public-share-message" aria-live="polite">{message}</p>}
        {error && <p className="share-dialog-error" role="alert">{error}</p>}
        <div className="share-dialog-actions">
          {audience === "PUBLIC" && status.active && status.can_manage && <button type="button" className="danger-btn" disabled={busy} onClick={() => void revoke()}>Ngừng chia sẻ</button>}
          <button type="button" className="btn-cancel" onClick={() => setOpen(false)}>Đóng</button>
          <button type="button" className="btn-submit" disabled={!shareUrl} onClick={() => void copy()}>Sao chép</button>
        </div>
      </section>
    </div>, document.body)}
  </>;
}
