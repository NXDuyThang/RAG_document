"use client";

import { FormEvent, useState } from "react";

interface HeaderSearchProps {
  targetPath: string;
}

export default function HeaderSearch({ targetPath }: HeaderSearchProps) {
  const [query, setQuery] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = query.trim();
    if (!normalized) return;
    window.location.href = `${targetPath}?query=${encodeURIComponent(normalized)}`;
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", alignItems: "center", gap: "10px", width: "min(680px, 100%)" }}>
      <input
        aria-label="Nội dung cần tìm"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        maxLength={1000}
        placeholder="Nhập từ khóa hoặc câu hỏi…"
        style={{ flex: 1, minWidth: 0, width: "auto", margin: 0, padding: "10px 12px", background: "#0f172a", border: "1px solid #475569", borderRadius: "6px", color: "white" }}
      />
      <button type="submit" className="btn-action" style={{ flexShrink: 0, width: "auto", marginTop: 0 }} disabled={!query.trim()}>
        Tìm kiếm
      </button>
    </form>
  );
}
