"use client";

import AnimatedIcon from "./AnimatedIcon";
import { useEffect, useRef, useState } from "react";
import { pickVietnameseVoice } from "./speechVoice";
import { createBrowserSpeechPlayback } from "./browserSpeechPlayback";

type SpeechState = "IDLE" | "SPEAKING" | "PAUSED";

export default function SpeechControls({ text, label = "Điều khiển đọc câu trả lời", showUnavailable = false }: { text: string; label?: string; showUnavailable?: boolean }) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<SpeechState>("IDLE");
  const utteranceRef = useRef<SpeechSynthesisUtterance>();
  const playbackRef = useRef<ReturnType<typeof createBrowserSpeechPlayback>>();
  const [error, setError] = useState("");
  useEffect(() => {
    setSupported("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
    return () => { playbackRef.current?.stop(); };
  }, []);
  useEffect(() => { playbackRef.current?.stop(); utteranceRef.current = undefined; setState("IDLE"); setError(""); }, [text]);
  function read() {
    if (!supported || !text.trim()) return;
    playbackRef.current?.stop();
    const playback = createBrowserSpeechPlayback({
      create: (part, ended, failed) => {
        const utterance = new SpeechSynthesisUtterance(part);
        const voice = pickVietnameseVoice(window.speechSynthesis.getVoices());
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang ?? "vi-VN";
        utterance.onend = ended; utterance.onerror = failed;
        utteranceRef.current = utterance;
        return utterance;
      },
      speak: (utterance) => window.speechSynthesis.speak(utterance),
      cancel: () => window.speechSynthesis.cancel(),
      finished: (failed) => { utteranceRef.current = undefined; setState("IDLE"); if (failed) setError("Không thể đọc bằng trình duyệt. Hãy thử lại hoặc kiểm tra giọng đọc trên thiết bị."); },
    });
    playbackRef.current = playback; setError(""); setState("SPEAKING"); playback.start(text);
  }
  function toggle() { if (state === "SPEAKING") { window.speechSynthesis.pause(); setState("PAUSED"); } else { window.speechSynthesis.resume(); setState("SPEAKING"); } }
  function stop() { playbackRef.current?.stop(); utteranceRef.current = undefined; setState("IDLE"); }
  if (!text.trim()) return showUnavailable ? <p role="status">Tài liệu chưa có nội dung văn bản để đọc.</p> : null;
  if (!supported) return showUnavailable ? <p role="status">Trình duyệt này chưa hỗ trợ đọc văn bản.</p> : null;
  return <><div className="speech-controls" role="group" aria-label={label}>{state === "IDLE" ? <button type="button" onClick={read}><AnimatedIcon name="play" size={20} /> Đọc</button> : <><button type="button" onClick={toggle}><AnimatedIcon name={state === "PAUSED" ? "play" : "pause"} size={20} />{state === "PAUSED" ? " Tiếp tục" : " Tạm dừng"}</button><button type="button" onClick={stop}><AnimatedIcon name="stop" size={20} /> Dừng</button></>}</div>{error && <p role="alert">{error}</p>}</>;
}
