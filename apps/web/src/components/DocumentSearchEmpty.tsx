// Lucian UX/UI Prompt #092 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#092
import type { RefObject } from "react";
import "./lucian-document-filters.css";

export default function DocumentSearchEmpty({ hasQuery, searchInput, onClearFilters }: {
  hasQuery: boolean;
  searchInput: RefObject<HTMLInputElement>;
  onClearFilters?: () => void;
}) {
  return <section className="ux u092" aria-label="Kết quả tìm tài liệu">
    <div className="u092-art" aria-hidden="true"><svg viewBox="0 0 150 92">
      <path className="u092-shelf" d="M8 30h134M8 56h134M8 82h134" />
      <g className="u092-lens"><circle cx="34" cy="38" r="20" /><path className="u092-gl" d="M24 30a12 12 0 0 1 8-5" /><path d="M48 52l14 14" /></g>
    </svg></div>
    <p className="u092-nt" role="status">{hasQuery || onClearFilters ? "Không tìm thấy tài liệu phù hợp" : "Chưa có tài liệu để hiển thị"}</p>
    <div className="u092-sgs">
      {onClearFilters && <button type="button" className="u092-sg" onClick={() => { searchInput.current?.focus(); onClearFilters(); }}>Bỏ bộ lọc</button>}
      <button type="button" className="u092-sg" onClick={() => { searchInput.current?.focus(); searchInput.current?.select(); }}>{hasQuery ? "Sửa từ khóa" : "Nhập từ khóa"}</button>
    </div>
  </section>;
}
