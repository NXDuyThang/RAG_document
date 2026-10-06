"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";

export type AnimatedIconName = "search" | "document" | "chat" | "lock" | "unlock" | "user" | "share" | "download" | "upload" | "folder" | "chart" | "logout" | "copy" | "add" | "building" | "play" | "pause" | "stop" | "bookmark" | "eye" | "volume" | "mute" | "close" | "trash" | "reload" | "arrow" | "grid" | "list" | "check" | "warning";

/** Local Flaticon GIFs load only while the containing control is hovered or focused. */
export default function AnimatedIcon({ name, size = 24, className = "", direction = "right", crossed = false }: { name: AnimatedIconName; size?: number; className?: string; direction?: "right" | "left" | "up" | "down"; crossed?: boolean }) {
  const element = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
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
  }, [name]);
  const base = `/icons/flaticon/${name}`;
  return <span ref={element} aria-hidden="true" className={`animated-icon animated-icon-${direction}${crossed ? " animated-icon-crossed" : ""} ${className}`} style={{ "--animated-icon-size": `${size}px` } as CSSProperties}>
    <Image src={`${base}.png`} width={size} height={size} alt="" unoptimized draggable={false} />
    {active && !failed && <Image className="animated-icon-motion" src={`${base}.gif`} width={size} height={size} alt="" unoptimized draggable={false} onError={() => setFailed(true)} />}
  </span>;
}
