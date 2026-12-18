"use client";

import type { ReactNode } from "react";
import AnimatedIcon from "./AnimatedIcon";
import { Follow } from "./DocumentWorkflows";
import { ControlIcon } from "./ControlIcon";

const modes = [
  ["INFO", "Thông tin", <ControlIcon key="info" name="info" />],
  ["TEXT", "Nội dung", <AnimatedIcon key="text" name="document" size={18}/>],
  ["AUDIO", "Âm thanh", <AnimatedIcon key="audio" name="volume" size={18}/>],
  ["SUMMARY", "Tóm tắt", <ControlIcon key="summary" name="summary" />],
  ["QA", "Hỏi đáp", <AnimatedIcon key="qa" name="chat" size={18}/>]
] as const;
type Mode = typeof modes[number][0];

export function DocumentModes({ value, change, ready, summary, admin = false, editing = false }: {
  value: Mode; change: (mode: Mode) => void; ready: boolean; summary: boolean; admin?: boolean; editing?: boolean;
}) {
  const selected = ready ? value : "INFO";
  return <div className="doc-modes" role="tablist" aria-label="Chế độ xem tài liệu"
    onKeyDown={event => {
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
      const index = buttons.indexOf(event.target as HTMLButtonElement);
      if (index < 0) return;
      const keys: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 };
      const next = keys[event.key];
      if (typeof next !== "number") return;
      event.preventDefault();
      const target = buttons[(next + buttons.length) % buttons.length];
      target?.focus();
      target?.click();
    }}>
    {modes.map(([mode, label, icon]) => {
      if ((mode === "SUMMARY" && !summary) || (admin && !ready && mode !== "INFO")) return null;
      return <button key={mode} type="button" role="tab" id={"doc-mode-" + mode}
        aria-selected={selected === mode} tabIndex={selected === mode ? 0 : -1}
        disabled={editing ? mode !== "TEXT" : !ready && mode !== "INFO"}
        onClick={() => change(mode)}>{icon}<span>{label}</span></button>;
    })}
  </div>;
}



export function DocumentToolbar({ back, doc, busy, download, children }: {
  back:string; doc:{id:string;status:string} | null | undefined; busy:boolean; download:()=>void; children:ReactNode;
}) {
  return <div className="document-detail-toolbar doc-tools">
    <a href={back} title="Quay lại kho tài liệu" aria-label="Quay lại kho tài liệu"><AnimatedIcon name="arrow" direction="left" size={19}/><span>Kho tài liệu</span></a>
    {doc && <div className="document-detail-actions" role="group" aria-label="Thao tác tài liệu">
      {doc.status === "READY" && <Follow key={doc.id} id={doc.id} />}
      {children}
      <button type="button" className="doc-download" disabled={busy || doc.status !== "READY"} aria-label="Tải bản gốc" title="Tải bản gốc" onClick={download}>
        <AnimatedIcon name="download" size={19}/><span>{busy ? "Đang tải…" : "Tải bản gốc"}</span>
      </button>
    </div>}
  </div>;
}
