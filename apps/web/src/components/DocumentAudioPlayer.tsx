"use client";

import { confirmAction } from "./confirmAction";
import type { DocumentAudioDto, DocumentAudioResponse } from "@document-rag/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import StoredDocumentAudioPlayer from "./StoredDocumentAudioPlayer";
import AnimatedIcon from "./AnimatedIcon";
import DocumentReloadButton from "./DocumentReloadButton";

interface Props { apiBase: string; documentId: string; title: string; token: string }

export default function DocumentAudioPlayer({ apiBase, documentId, title, token }: Props) {
  const [status, setStatus] = useState<DocumentAudioResponse["data"]>();
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(""); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const [selectedVersion, setSelectedVersion] = useState("");
  const endpoint = `${apiBase}/documents/${documentId}/audio`;
  const scope = `${endpoint}:${token}`;
  const activeScope = useRef(scope);
  const loadSequence = useRef(0);
  const pendingVersion = useRef<string>();
  const mutationScope = useRef<string>();
  activeScope.current = scope;
  const load = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++loadSequence.current;
    const current = () => !signal?.aborted && activeScope.current === scope && loadSequence.current === sequence;
    try {
      const response = await fetch(endpoint, { headers: { authorization: `Bearer ${token}` }, cache: "no-store", signal });
      if (!response.ok) throw new Error();
      const body = await response.json() as DocumentAudioResponse;
      if (!current()) return;
      const pending = pendingVersion.current;
      const ready = body.data.versions ?? (body.data.audio?.status === "READY" ? [body.data.audio] : []);
      if (pending && ready.some(item => item.id === pending)) {
        setSelectedVersion(pending); pendingVersion.current = undefined;
      } else if (pending && body.data.audio?.id === pending && body.data.audio.status === "FAILED") {
        pendingVersion.current = undefined;
      }
      const voices = body.data.voices.filter(item => item.id.startsWith("vieneu__"));
      setStatus({ ...body.data, voices }); setVoice(current => voices.some(item => item.id === current) ? current : voices.find(item => item.id === body.data.audio?.voice_id)?.id ?? voices[0]?.id ?? ""); setError("");
    } catch { if (current()) setError("Không thể tải phiên bản âm thanh. Hãy thử lại."); }
    finally { if (current()) setLoading(false); }
  }, [endpoint, scope, token]);
  useEffect(() => {
    const controller = new AbortController(); activeScope.current = scope;
    pendingVersion.current = undefined; mutationScope.current = undefined;
    setStatus(undefined); setLoading(true); setBusy(false); setVoice(""); setSelectedVersion(""); setError(""); setMessage("");
    void load(controller.signal);
    return () => { controller.abort(); activeScope.current = ""; };
  }, [load, scope]);
  const versions = status?.versions ?? (status?.audio?.status === "READY" ? [status.audio] : []);
  const selectedAudio = versions.find((item) => item.id === selectedVersion) ?? versions[0];
  const processing = status?.audio?.status === "PENDING" || status?.audio?.status === "PROCESSING";
  const generationProgress = status?.audio?.generation_progress;
  const generationPercent = generationProgress ? Math.min(99, Math.floor(generationProgress.completed_sections / generationProgress.total_sections * 100)) : undefined;
  const statusLabel = status?.audio ? ({ PENDING: "Chờ tạo", PROCESSING: "Đang tạo", READY: "Sẵn sàng", FAILED: "Tạo thất bại" })[status.audio.status] : "Chưa tạo";
  useEffect(() => {
    if (!processing) return;
    const controller = new AbortController();
    let timer: number;
    const poll = async () => { await load(controller.signal); if (!controller.signal.aborted) timer = window.setTimeout(() => void poll(), 3000); };
    timer = window.setTimeout(() => void poll(), 3000);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load, processing]);
  async function change(method: "POST" | "DELETE", audioId?: string) {
    if (mutationScope.current === scope) return;
    mutationScope.current = scope; loadSequence.current++;
    setBusy(true); setError(""); setMessage("");
    if (method === "POST" && selectedAudio) setSelectedVersion(selectedAudio.id);
    try {
      const response = await fetch(audioId ? `${endpoint}/${audioId}` : endpoint, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify({ voice_id: voice, regenerate: Boolean(status?.audio) }) } : {}) });
      if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error?.message ?? "Không thể thực hiện yêu cầu âm thanh. Hãy thử lại."); }
      if (activeScope.current !== scope) return;
      if (method === "POST") {
        const body = await response.json() as { data: DocumentAudioDto };
        if (activeScope.current !== scope) return;
        pendingVersion.current = body.data.id;
      }
      await load();
      if (activeScope.current === scope && method === "DELETE") setMessage("Đã xóa phiên bản âm thanh đã chọn.");
    } catch (reason) { if (activeScope.current === scope) setError(reason instanceof Error ? reason.message : "Không thể thực hiện yêu cầu."); }
    finally { if (mutationScope.current === scope) mutationScope.current = undefined; if (activeScope.current === scope) setBusy(false); }
  }
  return <div className="document-audio-version">
    {loading && <p role="status">Đang tải phiên bản âm thanh…</p>}
    {error && <div role="alert" className="document-audio-error"><span>{error}</span><DocumentReloadButton disabled={busy || loading} onReload={() => load()} /></div>}
    {!loading && status && <>
      {!status.audio && !versions.length && <section className="document-audio-empty"><h3>Chưa có phiên bản âm thanh</h3><p>{status.can_manage ? "Tạo một phiên bản âm thanh từ nội dung hiện tại để người đọc nghe lại." : "Người quản lý chưa tạo phiên bản âm thanh cho tài liệu này."}</p></section>}
      {processing && !status.can_manage && <p className="audio-version-notice" role="status">Đang tạo phiên bản âm thanh… Bạn có thể rời trang và quay lại sau.</p>}
      {status.audio?.status === "FAILED" && <p role="alert" className="document-audio-error">{status.audio.error ?? "Không thể tạo âm thanh. Hãy thử lại."}</p>}
      {versions.length > 0 && <section className="audio-version-selector"><label>Bản âm thanh đã lưu<select value={selectedAudio?.id ?? ""} disabled={busy} onChange={(event) => { pendingVersion.current = undefined; setSelectedVersion(event.target.value); }}>{versions.map((item, index) => <option key={item.id} value={item.id}>{index === 0 ? "Mới nhất" : `Bản ${versions.length - index}`} · {item.voice_name} · {new Date(item.created_at).toLocaleString("vi-VN")}</option>)}</select></label><p>{versions.length} bản đã lưu. Chọn một bản để nghe lại.</p></section>}
      {selectedAudio && <StoredDocumentAudioPlayer key={selectedAudio.id} audio={selectedAudio} title={title} sectionBase={`${endpoint}/${selectedAudio.id}/sections`} token={token} />}
      {status.can_manage && <details className="audio-management" open={processing || !versions.length}><summary>Quản lý phiên bản âm thanh</summary>
        <div className="audio-management-heading"><h3>Phiên bản âm thanh</h3><span className={`audio-version-badge audio-version-badge-${status.audio?.status.toLowerCase() ?? "empty"}`}>{statusLabel}</span></div>
        <div className="audio-management-body">
          <p className="audio-management-description">Chọn giọng đọc để tạo âm thanh toàn tài liệu. Tài liệu dài được chia thành các phần và lưu lần lượt; các bản cũ được giữ lại cho đến khi bạn xóa.</p>
          {processing && <div className="audio-generation-progress">
            <p className="audio-generation-progress-label" role="status">{generationProgress ? `Đã tạo ${generationProgress.completed_sections}/${generationProgress.total_sections} phần · ${generationPercent}%` : "Đang chuẩn bị tạo âm thanh…"}</p>
            <progress max={100} value={generationPercent} aria-label="Tiến độ tạo âm thanh" aria-valuetext={generationProgress ? `Đã tạo ${generationProgress.completed_sections} trên ${generationProgress.total_sections} phần` : "Đang xử lý"} />
            <p className="audio-generation-progress-hint">{generationProgress && generationProgress.completed_sections === generationProgress.total_sections ? "Đang hoàn tất và kiểm tra bản âm thanh…" : "VieNeu xử lý lần lượt các yêu cầu. Tiến độ cập nhật sau mỗi phần đã tạo và lưu thành công."} Bạn có thể rời trang và quay lại sau.</p>
          </div>}
          <div className="audio-management-form"><label className="audio-management-voice">Giọng đọc<select value={voice} disabled={busy || processing || !status.can_generate} onChange={(event) => setVoice(event.target.value)}>{!status.voices.length && <option value="">Chưa cấu hình giọng đọc</option>}{status.voices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="stored-audio-controls audio-management-actions"><button type="button" className="btn-submit" aria-busy={busy || processing} disabled={busy || processing || !status.can_generate || !voice} onClick={() => void change("POST")}><span className={busy || processing ? "document-action-spinner" : undefined}><AnimatedIcon name={busy || processing ? "reload" : status.audio ? "replay" : "volume"} size={20} /></span>{busy ? "Đang xử lý…" : processing ? "Đang tạo âm thanh…" : status.audio ? status.audio.status === "FAILED" ? "Thử lại" : "Tạo lại âm thanh" : "Tạo phiên bản âm thanh"}</button><button type="button" className="danger-btn" disabled={busy || processing || !status.audio} onClick={async () => { if (await confirmAction(selectedAudio ? "Xóa bản âm thanh đang chọn? Các bản khác vẫn được giữ lại." : "Xóa yêu cầu tạo âm thanh thất bại?")) void change("DELETE", selectedAudio?.id); }}><AnimatedIcon name="trash" size={18} />Xóa âm thanh</button></div></div>
          {!status.can_generate && <p className="audio-version-notice">Bộ máy tạo âm thanh chưa được cấu hình hoặc tài liệu chưa sẵn sàng.</p>}
          {selectedAudio && <div className="audio-version-metadata"><span>Giọng bản đang xem: <strong>{selectedAudio.voice_name}</strong></span><span>Tạo lúc: <time dateTime={selectedAudio.created_at}>{new Date(selectedAudio.created_at).toLocaleString("vi-VN")}</time></span></div>}
        </div></details>}
    </>}
    {message && <p className="audio-version-notice" role="status">{message}</p>}
  </div>;
}
