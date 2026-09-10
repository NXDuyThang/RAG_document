"use client";

import type { DocumentViewMode } from "./documentView";

export default function DocumentViewToggle({ value, disabled, onChange }: { value: DocumentViewMode; disabled?: boolean; onChange: (mode: DocumentViewMode) => void }) {
  return <div className="document-view-controls" aria-label="Kiểu hiển thị tài liệu">
    <span>Hiển thị</span>
    <div className="document-view-toggle">
      <button type="button" disabled={disabled} aria-label="Dạng lưới" aria-pressed={value === "grid"} onClick={() => onChange("grid")}>▦ <span>Lưới</span></button>
      <button type="button" disabled={disabled} aria-label="Dạng danh sách" aria-pressed={value === "list"} onClick={() => onChange("list")}>☷ <span>Danh sách</span></button>
    </div>
  </div>;
}
