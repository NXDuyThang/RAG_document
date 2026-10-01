"use client";

import type { StructuredDocumentDto } from "@document-rag/contracts";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { buildSpeechDocumentLines } from "./speechVoice";

type PlayerState = "IDLE" | "LOADING" | "PLAYING" | "PAUSED" | "FINISHED";
interface Alignment { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }
interface SpeechResponse { audio_base64: string; content_type: string; alignment: Alignment; model: string; voice_id: string }
interface SpeechVoiceOption { id: string; name: string }
interface Props { apiBase: string; documentId: string; title: string; text: string; structuredDocument?: StructuredDocumentDto | null; token: string }

function audioBlob(base64: string, contentType: string): Blob {
  const binary = window.atob(base64); const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: contentType });
}
function clock(seconds: number): string { const value = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0; return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`; }

export default function DocumentAudioPlayer({ apiBase, documentId, title, text, structuredDocument, token }: Props) {
  const lines = useMemo(() => buildSpeechDocumentLines(structuredDocument, text), [structuredDocument, text]);
  const [state, setState] = useState<PlayerState>("IDLE");
  const [index, setIndex] = useState(0); const [rate, setRate] = useState(1); const [volume, setVolume] = useState(1); const [repeat, setRepeat] = useState(false);
  const [alignment, setAlignment] = useState<Alignment>(); const [activeCharacter, setActiveCharacter] = useState(0); const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0); const [duration, setDuration] = useState(0); const [error, setError] = useState("");
  const [dragProgress, setDragProgress] = useState<number>(); const [transcriptOpen, setTranscriptOpen] = useState(false); const [voices, setVoices] = useState<SpeechVoiceOption[]>([]); const [voiceId, setVoiceId] = useState("");
  const audioRef = useRef<HTMLAudioElement>(); const objectUrlRef = useRef<string>(); const requestRef = useRef<AbortController>(); const indexRef = useRef(0); const repeatRef = useRef(false); const lastAudibleVolumeRef = useRef(1); const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => { repeatRef.current = repeat; }, [repeat]);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void fetch(`${apiBase}/speech/voices`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal }).then(async (response) => {
      const payload = await response.json().catch(() => null) as { data?: SpeechVoiceOption[] } | null;
      if (response.ok && payload?.data?.length) { setVoices(payload.data); setVoiceId((current) => current || payload.data![0]!.id); }
    }).catch(() => undefined);
    return () => controller.abort();
  }, [apiBase, token]);
  useEffect(() => () => { requestRef.current?.abort(); audioRef.current?.pause(); if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); }, []);
  useEffect(() => { transcriptRef.current?.querySelector<HTMLElement>(`[data-speech-index="${index}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [index]);

  function releaseAudio() { audioRef.current?.pause(); audioRef.current = undefined; if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = undefined; }

  async function loadAndPlay(lineIndex: number, seekTo = 0, seekFraction?: number) {
    const line = lines[lineIndex]; if (!line || !token) return;
    requestRef.current?.abort(); const controller = new AbortController(); requestRef.current = controller; releaseAudio();
    setError(""); setState("LOADING"); setElapsed(0); setDuration(0); indexRef.current = lineIndex; setIndex(lineIndex); setActiveCharacter(0);
    try {
      const response = await fetch(`${apiBase}/documents/${documentId}/speech`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ text: line.text, ...(voiceId ? { voice_id: voiceId } : {}) }), signal: controller.signal });
      const payload = await response.json().catch(() => null) as { data?: SpeechResponse; error?: { message?: string } } | null;
      if (!response.ok || !payload?.data) throw new Error(payload?.error?.message || "Không thể tạo giọng đọc");
      const url = URL.createObjectURL(audioBlob(payload.data.audio_base64, payload.data.content_type)); objectUrlRef.current = url; setAlignment(payload.data.alignment);
      const audio = new Audio(url); audioRef.current = audio; audio.playbackRate = rate; audio.volume = volume;
      audio.ontimeupdate = () => {
        const lineDuration = Number.isFinite(audio.duration) ? audio.duration : 0; setElapsed(audio.currentTime); setDuration(lineDuration);
        setProgress(lineDuration > 0 ? ((lineIndex + audio.currentTime / lineDuration) / lines.length) * 100 : 0);
        const times = payload.data!.alignment.character_start_times_seconds; let low = 0; let high = times.length;
        while (low < high) { const middle = Math.floor((low + high) / 2); if ((times[middle] ?? Infinity) <= audio.currentTime) low = middle + 1; else high = middle; }
        setActiveCharacter(Math.max(0, low - 1));
      };
      audio.onended = () => { if (lineIndex + 1 < lines.length) void loadAndPlay(lineIndex + 1); else if (repeatRef.current) void loadAndPlay(0); else { setProgress(100); setState("FINISHED"); } };
      await new Promise<void>((resolve, reject) => { audio.onloadedmetadata = () => resolve(); audio.onerror = () => reject(new Error("Không thể tải dữ liệu âm thanh")); });
      const loadedDuration = Number.isFinite(audio.duration) ? audio.duration : 0;
      audio.currentTime = seekFraction === undefined ? Math.min(Math.max(0, seekTo), loadedDuration) : loadedDuration * Math.min(1, Math.max(0, seekFraction));
      await audio.play(); setState("PLAYING");
    } catch (caught) { if (controller.signal.aborted) return; setError(caught instanceof Error ? caught.message : "Không thể tạo giọng đọc"); setState("IDLE"); }
  }

  function togglePause() { const audio = audioRef.current; if (!audio) return; if (state === "PLAYING") { audio.pause(); setState("PAUSED"); } else if (state === "PAUSED") { void audio.play(); setState("PLAYING"); } }
  function stop() { requestRef.current?.abort(); releaseAudio(); indexRef.current = 0; setIndex(0); setAlignment(undefined); setActiveCharacter(0); setProgress(0); setElapsed(0); setDuration(0); setState("IDLE"); }
  function setPlayerVolume(next: number) { setVolume(next); if (next > 0) lastAudibleVolumeRef.current = next; if (audioRef.current) audioRef.current.volume = next; }
  function toggleMute() { setPlayerVolume(volume > 0 ? 0 : lastAudibleVolumeRef.current || 1); }
  function seek(delta: number) {
    const audio = audioRef.current; if (!audio || !Number.isFinite(audio.duration)) return; const target = audio.currentTime + delta;
    if (target >= 0 && target <= audio.duration) audio.currentTime = target;
    else if (target > audio.duration && indexRef.current < lines.length - 1) void loadAndPlay(indexRef.current + 1, target - audio.duration);
    else if (target < 0 && indexRef.current > 0) void loadAndPlay(indexRef.current - 1, Number.MAX_SAFE_INTEGER);
    else audio.currentTime = Math.max(0, Math.min(audio.duration, target));
  }
  function seekToProgress(value: number) {
    const bounded = Math.min(100, Math.max(0, value));
    const position = (bounded / 100) * lines.length;
    const targetIndex = Math.min(lines.length - 1, Math.floor(position));
    setDragProgress(undefined);
    void loadAndPlay(targetIndex, 0, targetIndex === lines.length - 1 && bounded === 100 ? 1 : position - targetIndex);
  }

  if (lines.length === 0) return <section className="document-audio-empty"><h3>Chưa có nội dung âm thanh</h3><p>Tài liệu này chưa có nội dung có thể đọc.</p></section>;
  const currentText = lines[index]?.text ?? ""; const highlightEnd = alignment?.character_end_times_seconds[activeCharacter] !== undefined ? activeCharacter + 1 : 0;
  const primaryAction = state === "IDLE" || state === "FINISHED" ? () => void loadAndPlay(state === "FINISHED" ? 0 : indexRef.current) : state === "LOADING" ? undefined : togglePause;
  const primaryIcon = state === "LOADING" ? "…" : state === "PLAYING" ? "Ⅱ" : "▶";
  const primaryLabel = state === "LOADING" ? "Đang tạo giọng đọc" : state === "PLAYING" ? "Tạm dừng" : state === "PAUSED" ? "Tiếp tục" : state === "FINISHED" ? "Đọc lại" : "Bắt đầu đọc";

  return <section className="document-audio-page" aria-label={`Đọc tài liệu ${title}`}>
    <div className="document-audio-player">
      <div className="document-audio-kicker">BẢN ĐỌC TÀI LIỆU</div><h2>{title}</h2>
      <p className="document-audio-now">{state === "IDLE" ? "Chọn nút phát hoặc nhấn vào một dòng bên dưới" : lines[index]?.text}</p>
      <input className="document-audio-progress" type="range" min="0" max="100" step="0.1" value={dragProgress ?? progress} style={{ "--audio-progress": `${dragProgress ?? progress}%` } as CSSProperties} aria-label="Tua theo tiến độ tài liệu" onChange={(event) => setDragProgress(Number(event.target.value))} onPointerUp={(event) => seekToProgress(Number(event.currentTarget.value))} onKeyUp={(event) => { if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) seekToProgress(Number(event.currentTarget.value)); }} />
      <div className="document-audio-time"><span>{clock(elapsed)}</span><span>{clock(duration)}</span></div>
      <div className="document-audio-toolbar">
        <button type="button" className="document-audio-control document-audio-main-control" onClick={primaryAction} disabled={!primaryAction} aria-label={primaryLabel} title={primaryLabel}><span aria-hidden="true">{primaryIcon}</span></button>
        <button type="button" className="document-audio-control" onClick={stop} disabled={state === "IDLE"} aria-label="Dừng" title="Dừng"><span aria-hidden="true">■</span></button>
        <button type="button" className="document-audio-control document-audio-seek" onClick={() => seek(-5)} disabled={!audioRef.current} aria-label="Lùi 5 giây" title="Lùi 5 giây"><span aria-hidden="true">−5</span></button>
        <button type="button" className="document-audio-control document-audio-seek" onClick={() => seek(5)} disabled={!audioRef.current} aria-label="Tiến 5 giây" title="Tiến 5 giây"><span aria-hidden="true">+5</span></button>
        <button type="button" className={`document-audio-control${repeat ? " is-active" : ""}`} aria-pressed={repeat} onClick={() => setRepeat((value) => !value)} aria-label="Lặp lại nội dung" title="Lặp lại nội dung"><span aria-hidden="true">↻</span></button>
        <button type="button" className={`document-audio-control${transcriptOpen ? " is-active" : ""}`} aria-pressed={transcriptOpen} aria-controls="document-audio-transcript" onClick={() => setTranscriptOpen((value) => !value)} aria-label={transcriptOpen ? "Ẩn bản ghi" : "Hiện bản ghi"} title={transcriptOpen ? "Ẩn bản ghi" : "Hiện bản ghi"}><span className="audio-icon-transcript" aria-hidden="true"><i /><i /><i /></span></button>
        {voices.length > 1 && <label className="document-audio-voice" aria-label="Giọng đọc"><select value={voiceId} title="Giọng đọc" onChange={(event) => { stop(); setVoiceId(event.target.value); }}>{voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}</option>)}</select></label>}
        <label className="document-audio-rate" aria-label="Tốc độ đọc"><select value={rate} title="Tốc độ đọc" onChange={(event) => { const next = Number(event.target.value); setRate(next); if (audioRef.current) audioRef.current.playbackRate = next; }}><option value="0.85">0.85×</option><option value="1">1×</option><option value="1.1">1.1×</option><option value="1.25">1.25×</option></select></label>
        <div className="document-audio-volume-group"><button type="button" className={`document-audio-control${volume === 0 ? " is-muted" : ""}`} onClick={toggleMute} aria-label={volume === 0 ? "Bật âm thanh" : "Tắt tiếng"} title={volume === 0 ? "Bật âm thanh" : "Tắt tiếng"}><span className="audio-icon-volume" aria-hidden="true" /></button><label className="document-audio-volume" aria-label="Âm lượng"><input title={`Âm lượng ${Math.round(volume * 100)}%`} type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => setPlayerVolume(Number(event.target.value))} /></label></div>
      </div>
      <p className="document-audio-progress-label">{state === "FINISHED" ? "Đã đọc xong" : `Dòng ${index + 1}/${lines.length} · ${Math.round(progress)}%`}</p>
      {error && <p className="document-audio-error" role="alert">{error}</p>}
    </div>
    {transcriptOpen && <div className="document-audio-transcript-shell">
      <div className="document-audio-transcript-title"><small>BẢN GHI</small><h3>Nội dung tài liệu</h3></div>
      <div id="document-audio-transcript" className="document-audio-transcript" ref={transcriptRef} aria-label="Nội dung đọc đồng bộ">
        {lines.map((line, lineIndex) => <div key={line.id} role="button" tabIndex={0} data-speech-index={lineIndex} className={`audio-transcript-line audio-transcript-${line.type}${lineIndex === index && state !== "IDLE" ? " is-reading" : ""}`} data-heading-level={line.headingLevel} title="Đọc từ dòng này" onClick={() => void loadAndPlay(lineIndex)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); void loadAndPlay(lineIndex); } }}>
          {line.type === "list" && <span className="audio-transcript-marker" aria-hidden="true">•</span>}<span>{lineIndex === index && highlightEnd > 0 ? <><mark>{currentText.slice(0, highlightEnd)}</mark>{currentText.slice(highlightEnd)}</> : line.text}</span>
        </div>)}
      </div>
    </div>}
  </section>;
}
