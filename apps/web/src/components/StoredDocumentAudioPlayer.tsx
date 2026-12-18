"use client";

import AnimatedIcon from "./AnimatedIcon";

import type { DocumentAudioDto } from "@document-rag/contracts";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { audioSectionAt } from "./audioPlayback";
const clock = (seconds: number) => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, "0")}`;

export default function StoredDocumentAudioPlayer({ audio, title, sectionBase, token, allowDownload = false }: { audio: DocumentAudioDto; title: string; sectionBase: string; token?: string; allowDownload?: boolean }) {
  const media = useRef<HTMLAudioElement>(null);
  const controller = useRef<AbortController>();
  const objectUrl = useRef<string>();
  const currentIndex = useRef(-1);
  const desiredPlay = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [rate, setRate] = useState(1);
  const [repeat, setRepeat] = useState(false);
  const [transcript, setTranscript] = useState(false);
  const [volume, setVolume] = useState(1);
  const [dragProgress, setDragProgress] = useState<number>();
  const lastVolume = useRef(1);
  const settings = useRef({ rate, volume });
  settings.current = { rate, volume };
  const transcriptId = useId();
  const [error, setError] = useState("");
  const transcriptRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => {
    controller.current?.abort();
    media.current?.pause();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);
  useEffect(() => { if (media.current) { media.current.playbackRate = rate; media.current.volume = volume; } }, [rate, volume]);
  useEffect(() => { transcriptRef.current?.querySelector<HTMLElement>(`[data-audio-section="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" }); }, [activeIndex]);
  function stop() {
    controller.current?.abort(); desiredPlay.current = false;
    const player = media.current;
    if (player) { player.pause(); player.removeAttribute("src"); player.load(); }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = undefined; currentIndex.current = -1;
    setActiveIndex(-1); setPosition(0); setDragProgress(undefined); setPlaying(false); setLoading(false);
  }
  async function seek(seconds: number, play = desiredPlay.current) {
    const target = audioSectionAt(audio, seconds);
    const player = media.current;
    if (!target || !player) return;
    desiredPlay.current = play; setError("");
    if (currentIndex.current === target.section.index && player.readyState >= 1) {
      player.currentTime = Math.min(target.offset, player.duration || target.offset); setPosition(target.section.start_seconds + target.offset);
      if (play) await player.play().catch(() => { setError("Không thể phát âm thanh. Hãy bấm Phát để thử lại."); setPlaying(false); });
      else player.pause();
      return;
    }
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    player.pause(); setPlaying(false); setLoading(true); currentIndex.current = -1;
    try {
      const response = await fetch(`${sectionBase}/${target.section.index}`, { headers: token ? { authorization: `Bearer ${token}` } : {}, cache: "no-store", signal: request.signal });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (request.signal.aborted) return;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(blob);
      player.onloadedmetadata = () => {
        if (request.signal.aborted) return;
        player.currentTime = Math.min(target.offset, player.duration || target.offset); player.playbackRate = settings.current.rate; player.volume = settings.current.volume;
        setPosition(target.section.start_seconds + target.offset); setActiveIndex(target.section.index); setLoading(false);
        if (desiredPlay.current) void player.play().catch(() => { setError("Hãy bấm Phát để bắt đầu nghe trên trình duyệt này."); setPlaying(false); desiredPlay.current = false; });
      };
      currentIndex.current = target.section.index; player.src = objectUrl.current; player.load();
    } catch {
      if (!request.signal.aborted) { setError("Không thể tải âm thanh. Quyền truy cập hoặc phiên bản có thể đã thay đổi. Hãy tải lại trang."); setLoading(false); desiredPlay.current = false; }
    }
  }
  function toggle() {
    if (playing || loading) {
      desiredPlay.current = false; media.current?.pause();
      if (loading) { controller.current?.abort(); setLoading(false); }
      setPlaying(false);
    } else void seek(position >= audio.duration_seconds ? 0 : position, true);
  }
  function ended() {
    const next = audio.sections[currentIndex.current + 1];
    if (next) void seek(next.start_seconds, true);
    else if (repeat) void seek(0, true);
    else { desiredPlay.current = false; setPlaying(false); setPosition(audio.duration_seconds); }
  }
  function setPlayerVolume(value: number) { setVolume(value); if (value > 0) lastVolume.current = value; }
  function seekProgress(value: number) { setDragProgress(undefined); void seek(value / 100 * audio.duration_seconds); }
  const progress = audio.duration_seconds > 0 ? position / audio.duration_seconds * 100 : 0;
  const primaryLabel = loading ? "Hủy tải âm thanh" : playing ? "Tạm dừng" : "Phát âm thanh";
  return <section className="document-audio-page" aria-label={`Phiên bản âm thanh: ${title}`}>
    {audio.is_partial && <p className="audio-version-notice" role="status">Bản âm thanh chưa đầy đủ. Bạn có thể nghe toàn bộ phần đã tạo thành công.{token && audio.error ? ` ${audio.error}` : ""}</p>}
    <audio ref={media} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={ended} onError={() => { if (media.current?.getAttribute("src")) { setError("Không thể phát tệp âm thanh. Hãy thử lại."); setLoading(false); desiredPlay.current = false; } }} onTimeUpdate={() => {
      const section = audio.sections[currentIndex.current];
      if (section && media.current) setPosition(Math.min(audio.duration_seconds, section.start_seconds + Math.min(media.current.currentTime, section.duration_seconds)));
    }} />
    <div className="document-audio-player">
      <h3 className="document-audio-heading">Bản đọc tài liệu</h3><h2>{title}</h2>
      <p className="document-audio-now">{loading ? "Đang tải âm thanh…" : activeIndex >= 0 ? audio.sections[activeIndex]?.text : "Chọn nút phát hoặc nhấn vào một dòng trong bản ghi"}</p>
      {audio.is_stale && <p className="document-audio-stale" role="status"><AnimatedIcon name="warning" size={20} /> Âm thanh được tạo từ phiên bản nội dung cũ.</p>}
      <input className="document-audio-progress" type="range" min={0} max={100} step={0.1} value={dragProgress ?? progress} style={{ "--audio-progress": `${dragProgress ?? progress}%` } as CSSProperties} aria-label="Tua theo tiến độ tài liệu" aria-valuetext={`${clock((dragProgress ?? progress) / 100 * audio.duration_seconds)} trên ${clock(audio.duration_seconds)}`} onChange={(event) => setDragProgress(Number(event.target.value))} onPointerUp={(event) => seekProgress(Number(event.currentTarget.value))} onKeyUp={(event) => { if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) seekProgress(Number(event.currentTarget.value)); }} />
      <div className="document-audio-time"><span>{clock(position)}</span><span>{clock(audio.duration_seconds)}</span></div>
      <div className="document-audio-toolbar">
        <div className="document-audio-transport" role="group" aria-label="Điều khiển phát">
        <button type="button" className="document-audio-control document-audio-main-control" onClick={toggle} aria-label={primaryLabel} title={primaryLabel}><span className={loading ? "document-action-spinner" : undefined}><AnimatedIcon name={loading ? "reload" : playing ? "pause" : "play"} size={28} /></span></button>
        <button type="button" className="document-audio-control" onClick={stop} disabled={activeIndex < 0 && !loading} aria-label="Dừng" title="Dừng"><AnimatedIcon name="stop" /></button>
        <button type="button" className="document-audio-control document-audio-seek" onClick={() => void seek(position - 5)} aria-label="Lùi 5 giây" title="Lùi 5 giây"><span aria-hidden="true">−5</span></button>
        <button type="button" className="document-audio-control document-audio-seek" onClick={() => void seek(position + 5)} aria-label="Tiến 5 giây" title="Tiến 5 giây"><span aria-hidden="true">+5</span></button>
        <button type="button" className="document-audio-control" onClick={() => void seek(0, true)} aria-label="Phát lại từ đầu" title="Phát lại từ đầu"><AnimatedIcon name="replay" /></button>
        </div>
        <div className="document-audio-options" role="group" aria-label="Tùy chọn nghe">
        <button type="button" className={`document-audio-control${repeat ? " is-active" : ""}`} aria-pressed={repeat} onClick={() => setRepeat(!repeat)} aria-label="Lặp lại nội dung" title="Lặp lại nội dung"><AnimatedIcon name="repeat" /></button>
        <button type="button" className={`document-audio-control${transcript ? " is-active" : ""}`} aria-expanded={transcript} aria-controls={transcriptId} onClick={() => setTranscript(!transcript)} aria-label={transcript ? "Ẩn bản ghi" : "Hiện bản ghi"} title={transcript ? "Ẩn bản ghi" : "Hiện bản ghi"}><AnimatedIcon name="document" /></button>
        <label className="document-audio-rate"><span>Tốc độ</span><select value={rate} aria-label="Tốc độ đọc" title="Tốc độ đọc" onChange={(event) => setRate(Number(event.target.value))}>{[0.75, 0.85, 1, 1.1, 1.25, 1.5, 2].map((value) => <option key={value} value={value}>{value}×</option>)}</select></label>
        </div>
        <div className="document-audio-volume-group"><button type="button" className={`document-audio-control${volume === 0 ? " is-muted" : ""}`} onClick={() => setPlayerVolume(volume > 0 ? 0 : lastVolume.current)} aria-label={volume === 0 ? "Bật âm thanh" : "Tắt tiếng"} title={volume === 0 ? "Bật âm thanh" : "Tắt tiếng"}><AnimatedIcon name={volume === 0 ? "mute" : "volume"} /></button><label className="document-audio-volume"><input aria-label="Âm lượng" title={`Âm lượng ${Math.round(volume * 100)}%`} type="range" min={0} max={1} step={0.05} value={volume} onChange={(event) => setPlayerVolume(Number(event.target.value))} /></label></div>
      </div>
      <p className="document-audio-progress-label">{position >= audio.duration_seconds ? "Đã đọc xong" : activeIndex >= 0 ? `Đoạn ${activeIndex + 1}/${audio.sections.length} · ${Math.round(progress)}%` : "Sẵn sàng"}<span className="document-audio-voice-label">Giọng đọc: {audio.voice_name}</span></p>
      {error && <p role="alert" className="document-audio-error">{error}</p>}
    </div>
    {transcript && <div className="document-audio-transcript-shell">
      <div className="document-audio-transcript-title"><small>BẢN GHI</small><h3>Nội dung tài liệu</h3></div>
      <div id={transcriptId} className="document-audio-transcript" ref={transcriptRef} aria-label="Bản lời đọc">
        {audio.sections.map((section) => <div key={section.index} data-audio-section={section.index} className="document-audio-transcript-row">
          <button type="button" className={`audio-transcript-line${activeIndex === section.index ? " is-reading" : ""}`} aria-current={activeIndex === section.index ? "true" : undefined} title="Đọc từ đoạn này" onClick={() => void seek(section.start_seconds, true)}><span className="audio-transcript-time">{clock(section.start_seconds)}</span><span>{section.text}</span></button>
        </div>)}
      </div>
    </div>}
    {allowDownload && <details className="document-audio-downloads"><summary>Tải phiên bản âm thanh</summary><div>{audio.sections.map((section) => <a className="public-download-button public-download-button-secondary" key={section.index} href={`${sectionBase}/${section.index}?download=1`} download><AnimatedIcon name="download" size={24} />Tải phần {section.index + 1}</a>)}</div></details>}
  </section>;
}
