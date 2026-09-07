"use client";

import { FormEvent, useEffect, useState } from "react";
import { DocumentListFilterValues, emptyDocumentListFilters } from "./documentListFilters";

interface Option { id: string; name: string; code: string }

export default function DocumentFiltersPanel({ values, departments, categories, showStatus, busy, onApply, onReset }: {
  values: DocumentListFilterValues; departments: Option[]; categories: Option[];
  showStatus?: boolean; busy?: boolean;
  onApply: (values: DocumentListFilterValues) => void; onReset: () => void;
}) {
  const [draft, setDraft] = useState(values);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  useEffect(() => setDraft(values), [values]);
  const set = (key: keyof DocumentListFilterValues, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => { event.preventDefault(); onApply(draft); };
  return (
    <form className="document-filters" onSubmit={submit}>
      <div className="document-filter-primary">
        <label className="document-filter-search">Tìm theo tên tài liệu<input value={draft.query} onChange={(event) => set("query", event.target.value)} maxLength={300} placeholder="Nhập một phần tên tài liệu..." /></label>
        <button type="button" className="secondary" disabled={busy} aria-expanded={advancedOpen} aria-controls="document-advanced-filters" onClick={() => setAdvancedOpen((open) => !open)}>{advancedOpen ? "Ẩn bớt" : "Thêm"}</button>
        <button type="submit" disabled={busy}>{busy ? "Đang tìm..." : "Tìm kiếm"}</button>
      </div>
      {advancedOpen && <div id="document-advanced-filters" className="document-filter-advanced">
      <label>Phòng ban<select value={draft.departmentId} onChange={(event) => set("departmentId", event.target.value)}><option value="">Tất cả</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></label>
      <label>Danh mục<select value={draft.categoryId} onChange={(event) => set("categoryId", event.target.value)}><option value="">Tất cả</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></label>
      {showStatus && <label>Trạng thái<select value={draft.status} onChange={(event) => set("status", event.target.value)}><option value="">Tất cả</option><option value="PENDING">PENDING</option><option value="PROCESSING">PROCESSING</option><option value="READY">READY</option><option value="FAILED">FAILED</option></select></label>}
      <label>Loại tệp<select value={draft.fileType} onChange={(event) => set("fileType", event.target.value)}><option value="">Tất cả</option><option value="PDF">PDF</option><option value="DOC">DOC</option><option value="DOCX">DOCX</option><option value="XLS">XLS</option><option value="XLSX">XLSX</option></select></label>
      <div className="document-filter-actions"><button type="button" className="secondary" disabled={busy} onClick={() => { setDraft(emptyDocumentListFilters); onReset(); }}>Xóa bộ lọc</button></div>
      </div>}
    </form>
  );
}
