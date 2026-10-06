"use client";

import AnimatedIcon from "./AnimatedIcon";
import { useEffect, useRef, useState } from "react";
import { pickVietnameseVoice } from "./speechVoice";

type SpeechState = "IDLE" | "SPEAKING" | "PAUSED";

export default function SpeechControls({ text }: { text: string }) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<SpeechState>("IDLE");
  const utteranceRef = useRef<SpeechSynthesisUtterance>();
  useEffect(() => {
    setSupported("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
    return () => { if (utteranceRef.current) window.speechSynthesis.cancel(); };
  }, []);
  function read() {
    if (!supported || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    const voice = pickVietnameseVoice(window.speechSynthesis.getVoices());
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "vi-VN";
    utterance.onend = utterance.onerror = () => { utteranceRef.current = undefined; setState("IDLE"); };
    utteranceRef.current = utterance; setState("SPEAKING"); window.speechSynthesis.speak(utterance);
  }
  function toggle() { if (state === "SPEAKING") { window.speechSynthesis.pause(); setState("PAUSED"); } else { window.speechSynthesis.resume(); setState("SPEAKING"); } }
  function stop() { window.speechSynthesis.cancel(); utteranceRef.current = undefined; setState("IDLE"); }
  if (!supported || !text.trim()) return null;
  return <div className="speech-controls" aria-label="Điều khiển đọc câu trả lời">{state === "IDLE" ? <button type="button" onClick={read}><AnimatedIcon name="play" size={20} /> Đọc</button> : <><button type="button" onClick={toggle}><AnimatedIcon name={state === "PAUSED" ? "play" : "pause"} size={20} />{state === "PAUSED" ? " Tiếp tục" : " Tạm dừng"}</button><button type="button" onClick={stop}><AnimatedIcon name="stop" size={20} /> Dừng</button></>}</div>;
}
