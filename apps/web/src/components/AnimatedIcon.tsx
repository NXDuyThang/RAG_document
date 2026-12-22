"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";

export type AnimatedIconName = "search" | "document" | "chat" | "lock" | "unlock" | "user" | "share" | "download" | "upload" | "folder" | "chart" | "logout" | "copy" | "add" | "building" | "play" | "pause" | "stop" | "bookmark" | "eye" | "volume" | "mute" | "close" | "trash" | "reload" | "replay" | "repeat" | "reply" | "arrow" | "grid" | "list" | "check" | "warning" | "like" | "dislike" | "attach" | "pin" | "pencil";

const thumb = <><path d="M7 10h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3M7 10v11h10a2 2 0 0 0 2-1.7l1.1-7a2 2 0 0 0-2-2.3H14V5a3 3 0 0 0-3-3l-4 8Z" /></>;

const standardIcons: Record<AnimatedIconName, ReactNode> = {
  pin: <path d="M15 3l6 6-3 1-4 5v4l-9-9h4l5-4zM10 14l-7 7"/>,
  pencil: <path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4"/>,
  attach: <path d="m20 11-8.8 8.8a4.4 4.4 0 0 1-6.2-6.2l10-10a3 3 0 0 1 4.2 4.2l-9.4 9.4a1.5 1.5 0 0 1-2.1-2.1L16 6.8" />,
  like: thumb,
  dislike: <g transform="rotate(180 12 12)">{thumb}</g>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  document: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
  chat: <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z" />,
  lock: <><rect x="4" y="10" width="16" height="12" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4" /></>,
  unlock: <><rect x="4" y="10" width="16" height="12" rx="2" /><path d="M8 10V6a4 4 0 0 1 7.5-2" /></>,
  user: <><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" /></>,
  download: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M12 3v12m-5-5 5 5 5-5" />,
  upload: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M12 15V3m-5 5 5-5 5 5" />,
  folder: <path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
  chart: <path d="M3 3v18h18M7 16v-5m5 5V7m5 9V4" />,
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5M21 12H9" />,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  add: <path d="M12 5v14M5 12h14" />,
  building: <><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 21v-6h6v6M3 21h18" /></>,
  play: <path d="m7 3 14 9-14 9Z" />,
  pause: <><rect x="5" y="4" width="4" height="16" rx="1" /><rect x="15" y="4" width="4" height="16" rx="1" /></>,
  stop: <rect x="5" y="5" width="14" height="14" rx="1" />,
  bookmark: <path d="M19 21 12 16 5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z" />,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  volume: <><path d="m11 5-6 4H2v6h3l6 4Z" /><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /></>,
  mute: <><path d="m11 5-6 4H2v6h3l6 4Z" /><path d="m16 9 6 6m0-6-6 6" /></>,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
  reload: <path d="M21 4v6h-6M21 10a9 9 0 1 0-.6 6" />,
  replay: <path d="M3 10a9 9 0 1 1 2.6 8.4M3 4v6h6" />,
  reply: <path d="m9 5-6 6 6 6m-6-6h11a6 6 0 0 1 6 6v2" />,
  repeat: <><path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-3v4a3 3 0 0 1-3 3H3" /></>,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  check: <path d="m5 12 4 4L19 6" />,
  warning: <><path d="M10.3 3.9 2 18.2A2 2 0 0 0 3.7 21h16.6a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 4h.01" /></>,
};

/** Standard SVGs by default; the home page opts into animated Flaticon assets. */
export default function AnimatedIcon({ name, size = 24, className = "", direction = "right", crossed = false, animated = false }: { name: AnimatedIconName; size?: number; className?: string; direction?: "right" | "left" | "up" | "down"; crossed?: boolean; animated?: boolean }) {
  const element = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setActive(false);
    setFailed(false);
    if (!animated) return;
    const host = element.current?.closest<HTMLElement>("button, a, summary, article, [data-icon-interaction]") ?? element.current;
    if (!host) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setActive(!reducedMotion.matches && !host.matches(":disabled") && (host.matches(":hover") || host.contains(document.activeElement)));
    const afterBlur = () => queueMicrotask(update);
    const events = ["pointerenter", "pointerleave", "focusin"];
    events.forEach((event) => host.addEventListener(event, update));
    host.addEventListener("focusout", afterBlur);
    reducedMotion.addEventListener("change", update);
    update();
    return () => {
      events.forEach((event) => host.removeEventListener(event, update));
      host.removeEventListener("focusout", afterBlur);
      reducedMotion.removeEventListener("change", update);
    };
  }, [name, animated]);
  const base = `/icons/flaticon/${name}`;
  return <span ref={element} aria-hidden="true" className={`animated-icon${name === "reload" ? " refresh-cw" : ""}${animated ? "" : " standard-icon"} animated-icon-${direction}${crossed ? " animated-icon-crossed" : ""} ${className}`} style={{ "--animated-icon-size": `${size}px` } as CSSProperties}>
    {animated ? <Image src={`${base}.png`} width={size} height={size} alt="" unoptimized draggable={false} /> : <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">{standardIcons[name]}</svg>}
    {animated && active && !failed && <Image className="animated-icon-motion" src={`${base}.gif`} width={size} height={size} alt="" unoptimized draggable={false} onError={() => setFailed(true)} />}
  </span>;
}
