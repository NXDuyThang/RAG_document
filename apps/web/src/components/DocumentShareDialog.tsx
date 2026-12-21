"use client";

import AnimatedIcon from "./AnimatedIcon";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DocumentAudioResponse } from "@document-rag/contracts";
import { ControlIcon } from "./ControlIcon";

import { resolveShareExpiry, shareExpiryDate, type ShareExpiryOption } from "./shareExpiry";

interface ShareStatus {
  share_id?: string | null;
  approval_required?: boolean;
  document_updated_at?: string;
  document_access_level?: string;
  active: boolean;
  can_manage: boolean;
  short_code: string | null;
  allow_download: boolean;
  allow_original_view?: boolean;
  allow_audio?: boolean;
  allow_audio_download?: boolean;
  expires_at: string | null;
  created_at: string | null;
}

type ShareSettings = Pick<ShareStatus, "short_code" | "allow_download" | "allow_audio" | "allow_audio_download" | "expires_at">;

export default function DocumentShareDialog({ apiBase, documentId, token, canCreatePublic, accessLevel, listTitle, editShare }: {
  apiBase: string; documentId: string; token: string; canCreatePublic: boolean; accessLevel?: string; listTitle?: string;
  editShare?: { id: string; title: string; disabled?: boolean; onSaved: (settings: ShareSettings) => void };
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<"INTERNAL" | "PUBLIC">("INTERNAL");
  const [status, setStatus] = useState<ShareStatus>({ active: false, can_manage: true, short_code: null, allow_download: false, expires_at: null, created_at: null });
  const [allowDownload, setAllowDownload] = useState(false);
  const [allowAudio, setAllowAudio] = useState(false);
  const [allowAudioDownload, setAllowAudioDownload] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [canGenerateAudio, setCanGenerateAudio] = useState(false);
  const [canManageAudio, setCanManageAudio] = useState(false);
  const [expiry, setExpiry] = useState<ShareExpiryOption>("NONE");
  const [expiryChanged, setExpiryChanged] = useState(false);
  const [statusReady, setStatusReady] = useState(false);
  const [customExpiry, setCustomExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [approved, setApproved] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const internalUrl = typeof window === "undefined" ? `/documents/${documentId}` : `${window.location.origin}/documents/${documentId}`;
  const editUnavailable = Boolean(editShare && statusReady && (status.share_id !== editShare.id || !status.active || !status.can_manage || status.approval_required || !status.short_code));
  const showSettings = !editShare || (statusReady && !editUnavailable);
  const publicUrl = canCreatePublic && !editUnavailable && !status.approval_required && status.short_code && typeof window !== "undefined" ? `${window.location.origin}/s/${status.short_code}` : "";
  const shareUrl = audience === "PUBLIC" ? publicUrl : internalUrl;

  useEffect(() => {
    setApproved(false);
    if (!open || !canCreatePublic) return;
    const controller = new AbortController();
    setStatusReady(false);
    void fetch(`${apiBase}/documents/${documentId}/public-share`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Không thể tải trạng thái chia sẻ.");
        const body = await response.json() as { data: ShareStatus };
        if (controller.signal.aborted) return;
        setStatus(body.data);
        setAllowDownload(body.data.allow_download);
        setAllowAudio(body.data.allow_audio ?? false);
        setAllowAudioDownload(body.data.allow_audio_download ?? false);
        setExpiry(body.data.expires_at ? "CUSTOM" : "NONE");
        setCustomExpiry(body.data.expires_at ? shareExpiryDate(body.data.expires_at) : "");
        setExpiryChanged(false);
        setStatusReady(true);
      })
      .catch((reason) => { if (reason?.name !== "AbortError") setError(reason.message); });
    setAudioReady(false); setCanGenerateAudio(false); setCanManageAudio(false);
    void fetch(`${apiBase}/documents/${documentId}/audio`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const body = await response.json() as DocumentAudioResponse;
      setAudioReady(body.data.audio?.status === "READY" && !body.data.audio.is_stale); setCanGenerateAudio(body.data.can_generate); setCanManageAudio(body.data.can_manage);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [apiBase, canCreatePublic, documentId, open, refresh, token]);

  useEffect(() => {
    if (!open) return;
    const opener = trigger.current;
    closeButton.current?.focus();
    return () => { if (opener?.isConnected) opener.focus(); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) setOpen(false); };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", closeOnEscape); };
  }, [busy, open]);

  const allAvailablePermissionsSelected = allowDownload && (!canManageAudio || !audioReady || allowAudio && allowAudioDownload);

  function selectAllPermissions() {
    if (busy || !canCreatePublic || audience !== "PUBLIC" || status.active && !status.can_manage) return;
    setAllowDownload(true);
    if (canManageAudio && audioReady) {
      setAllowAudio(true);
      setAllowAudioDownload(true);
    }
  }

  async function savePublicShare() {
    if (busy || !statusReady || !canCreatePublic || !approved || !status.document_updated_at || editUnavailable) return;
    if (expiry === "CUSTOM" && !customExpiry) { setError("Hãy chọn ngày hết hạn."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const expiresAt = !expiryChanged && status.active && !status.approval_required ? status.expires_at ?? undefined : resolveShareExpiry(expiry, customExpiry);
      const saveAudio = editShare ? allowAudio : canManageAudio ? allowAudio && audioReady : status.allow_audio ?? false;
      const saveAudioDownload = editShare || canManageAudio ? saveAudio && allowAudioDownload : status.allow_audio_download ?? false;
      const response = await fetch(`${apiBase}/documents/${documentId}/public-share`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ approve_publication: true, expected_updated_at: status.document_updated_at, ...(editShare ? { expected_share_id: editShare.id } : {}),
          allow_download: allowDownload, allow_original_view: false, allow_audio: saveAudio, allow_audio_download: saveAudioDownload, ...(expiresAt ? { expires_at: expiresAt } : {}) }),
      });
      const body = await response.json().catch(() => null) as { data?: ShareSettings; error?: { message?: string } } | null;
      if (!response.ok || !body?.data) {
        if (response.status === 409) setRefresh(value => value + 1);
        throw new Error(body?.error?.message ?? (editShare ? "Không thể lưu cài đặt chia sẻ." : "Không thể tạo liên kết."));
      }
      const saved = body.data;
      setStatus(current => ({ ...current, active: true, can_manage: true, approval_required: false, ...saved }));
      setExpiry(saved.expires_at ? "CUSTOM" : "NONE");
      setCustomExpiry(saved.expires_at ? shareExpiryDate(saved.expires_at) : "");
      setExpiryChanged(false);
      setApproved(false);
      editShare?.onSaved(saved);
      setMessage(status.active ? "Đã cập nhật cài đặt chia sẻ." : "Đã tạo liên kết chia sẻ.");
    } catch (reason) { setApproved(false); setError(reason instanceof Error ? reason.message : "Không thể lưu cài đặt chia sẻ."); }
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
    <button ref={trigger} type="button" className={editShare ? "btn-secondary share-edit-button" : listTitle ? "document-share-button" : "doc-share"} title={editShare ? "Chỉnh sửa chia sẻ" : "Chia sẻ tài liệu"} aria-label={editShare ? `Chỉnh sửa chia sẻ ${editShare.title}` : listTitle ? `Chia sẻ ${listTitle}` : "Chia sẻ tài liệu"} aria-haspopup="dialog" disabled={editShare?.disabled} onClick={() => { setOpen(true); setAudience(editShare ? "PUBLIC" : "INTERNAL"); setStatusReady(false); setMessage(""); setError(""); }}>{editShare ? <><ControlIcon name="edit" />Chỉnh sửa</> : <AnimatedIcon name="share" size={19} />}</button>
    {open && createPortal(<div className="share-dialog-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <section className="share-dialog-modal share-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <div className="share-dialog-heading"><h3 id={`${id}-title`}>{editShare ? "Chỉnh sửa chia sẻ" : "Chia sẻ tài liệu"}</h3><button ref={closeButton} type="button" className="share-dialog-close" onClick={() => setOpen(false)} disabled={busy} aria-label="Đóng cửa sổ chia sẻ"><AnimatedIcon name="close" size={20} /></button></div>
        <div className="share-scroll"><p className="share-dialog-description">{editShare ? editShare.title : "Chọn người được xem và các phiên bản được chia sẻ."}</p>
        {!editShare && <fieldset className="share-audience"><legend>Ai có thể xem?</legend>
          <label className={audience === "INTERNAL" ? "is-selected" : ""}><input type="radio" name="share-audience" checked={audience === "INTERNAL"} onChange={() => setAudience("INTERNAL")} /><span><strong>Chỉ người trong hệ thống</strong><small>Đăng nhập và có quyền xem tài liệu</small></span></label>
          <label className={audience === "PUBLIC" ? "is-selected" : ""}><input type="radio" name="share-audience" checked={audience === "PUBLIC"} disabled={!canCreatePublic} onChange={() => setAudience("PUBLIC")} /><span><strong>Người có liên kết</strong><small>Xem qua trang chia sẻ công khai</small></span></label>
          {!canCreatePublic && <small>Chỉ Admin được tạo liên kết công khai cho tài liệu đã sẵn sàng.</small>}
        </fieldset>}
        {editUnavailable && <p className="share-dialog-note" role="status">Liên kết đã thay đổi hoặc không còn hoạt động. Hãy tải lại danh sách chia sẻ.</p>}
        {editShare && !statusReady && !error && <p className="share-dialog-note" role="status">Đang tải cài đặt chia sẻ…</p>}
        {showSettings && <>
        {audience === "INTERNAL" ? <p className="share-dialog-note">Liên kết yêu cầu đăng nhập và vẫn tuân thủ quyền hiện tại của tài liệu.</p> : status.active && !status.can_manage ? <p className="share-dialog-note">Liên kết công khai đã được tài khoản khác phát hành. Bạn có thể sao chép nhưng không thể thay đổi cài đặt hoặc thu hồi.</p> : <>
          <div className="share-permissions"><h4>Quyền của người xem <span>Chỉ xem</span></h4>
          <button type="button" className="btn-secondary share-select-all" disabled={busy || allAvailablePermissionsSelected} onClick={selectAllPermissions}>Chọn tất cả</button>
          <label className="share-checkbox"><input type="checkbox" checked disabled readOnly /> Xem nội dung</label>
          <label className="share-checkbox"><input type="checkbox" checked={allowDownload} disabled={busy} onChange={(event) => setAllowDownload(event.target.checked)} /> Cho phép tải bản gốc</label>
          <label className="share-checkbox"><input type="checkbox" checked={allowAudio && (Boolean(editShare) || audioReady)} disabled={busy || !canManageAudio || (!audioReady && !(editShare && allowAudio))} onChange={(event) => { setAllowAudio(event.target.checked); if (!event.target.checked) setAllowAudioDownload(false); }} /> Nghe phiên bản âm thanh đã lưu</label>
          {!audioReady && <p className="share-dialog-note">Chưa có phiên bản âm thanh hiện tại.{canGenerateAudio && !listTitle && !editShare && <button type="button" className="share-inline-action" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent("document-audio-open", { detail: documentId })); }}>Tạo phiên bản âm thanh <AnimatedIcon name="arrow" size={20} /></button>}</p>}
          <label className="share-checkbox"><input type="checkbox" checked={allowAudioDownload && allowAudio && (Boolean(editShare) || audioReady)} disabled={busy || !allowAudio || !canManageAudio || (!audioReady && !(editShare && allowAudioDownload))} onChange={(event) => setAllowAudioDownload(event.target.checked)} /> Cho phép tải phiên bản âm thanh (từng phần)</label>
          {!canManageAudio && <p className="share-dialog-note">Quyền chia sẻ phiên bản âm thanh do người quản lý quyết định.</p>}
          </div>
          <p className="share-dialog-note">Người có liên kết không cần đăng nhập. Họ được xem nội dung và các phiên bản bạn cho phép.</p>
          <div className="share-expiry"><label>Hết hạn<select value={expiry} disabled={busy} onChange={(event) => { setExpiry(event.target.value as ShareExpiryOption); setExpiryChanged(true); }}><option value="NONE">Không hết hạn</option><option value="1">1 ngày</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="CUSTOM">Ngày tùy chọn</option></select></label>
          {expiry === "CUSTOM" && <label>Ngày hết hạn<input type="date" min={shareExpiryDate(new Date())} max="9999-12-31" value={customExpiry} disabled={busy} onChange={(event) => { setCustomExpiry(event.target.value); setExpiryChanged(true); }} /></label>}
          </div>
        </>}
        <div className="share-link-block"><label htmlFor={`${id}-url`}>Liên kết chia sẻ</label><div className="share-link-row"><input id={`${id}-url`} value={shareUrl} readOnly placeholder={audience === "PUBLIC" ? "Tạo liên kết để hiển thị URL" : undefined} onFocus={(event) => event.currentTarget.select()} /><button type="button" className="btn-submit" disabled={!shareUrl} onClick={() => void copy()}>Sao chép</button></div></div>
        {audience === "PUBLIC" && publicUrl && <a href={publicUrl} target="_blank" rel="noreferrer" className="share-preview-link"><span><strong>Xem trước trang chia sẻ</strong><small>Mở trang dành cho người có liên kết</small></span><AnimatedIcon name="arrow" size={20} /></a>}
        {audience === "PUBLIC" && canCreatePublic && <>
          {(status.document_access_level ?? accessLevel) && (status.document_access_level ?? accessLevel) !== "PUBLIC" && <p className="share-dialog-note">Tài liệu đang giới hạn {(status.document_access_level ?? accessLevel) === "DEPARTMENT" ? "theo phòng ban" : "theo cá nhân hoặc nhóm được chỉ định"}. Chỉ duyệt nếu nội dung được phép cung cấp cho người ngoài hệ thống.</p>}
          {status.approval_required && <p className="share-dialog-note" role="status">Liên kết cũ đã bị chặn theo chính sách bảo mật. Duyệt lại sẽ tạo liên kết mới.</p>}
          <label className="share-publication-consent"><input type="checkbox" checked={approved} disabled={busy || !statusReady} onChange={event => setApproved(event.target.checked)} /><span>Tôi cho phép công khai nội dung tài liệu này ra bên ngoài hệ thống. Người có liên kết có thể xem mà không cần đăng nhập.</span></label>
        </>}
        </>}
        {message && <p className="public-share-message" aria-live="polite">{message}</p>}
        {error && <p className="share-dialog-error" role="alert">{error}</p>}
        </div><div className="share-dialog-actions">
          {!editShare && audience === "PUBLIC" && status.active && status.can_manage && <button type="button" className="danger-btn" disabled={busy} onClick={() => void revoke()}>Ngừng chia sẻ</button>}
          <button type="button" className="btn-cancel" disabled={busy} onClick={() => setOpen(false)}>Đóng</button>
          {audience === "PUBLIC" && canCreatePublic && !editUnavailable && (!status.active || status.can_manage) && <button type="button" className="btn-submit" disabled={busy || !statusReady || !approved || !status.document_updated_at} onClick={() => void savePublicShare()}>{busy ? "Đang lưu…" : editShare ? "Lưu cài đặt" : status.approval_required ? "Duyệt và tạo liên kết mới" : status.active ? "Lưu cài đặt" : "Tạo liên kết"}</button>}
        </div>
      </section>
    </div>, document.body)}
  </>;
}
