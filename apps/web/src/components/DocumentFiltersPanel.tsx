"use client";

import { FormEvent, useEffect, useState } from "react";
import { FILE_TYPE_FILTER_GROUPS } from "@document-rag/contracts";
import { countActiveDocumentFilters, DocumentListFilterValues, emptyDocumentListFilters, isDefaultDocumentListFilters } from "./documentListFilters";

interface Option { id: string; name: string; code: string }

export default function DocumentFiltersPanel({ values, departments, categories, showStatus, searchContent, busy, onApply, onReset }: {
  values: DocumentListFilterValues; departments: Option[]; categories: Option[];
  showStatus?: boolean; searchContent?: boolean; busy?: boolean;
  onApply: (values: DocumentListFilterValues) => void; onReset: () => void;
}) {
  const [draft, setDraft] = useState(values);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  useEffect(() => setDraft(values), [values]);
  const set = (key: keyof DocumentListFilterValues, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const setSort = (value: string) => {
    const [sortBy, sortOrder] = value.split(":") as [DocumentListFilterValues["sortBy"], DocumentListFilterValues["sortOrder"]];
    setDraft((current) => ({ ...current, sortBy, sortOrder }));
  };
  const submit = (event: FormEvent) => { event.preventDefault(); onApply(draft); };
  const reset = () => { setDraft(emptyDocumentListFilters); setAdvancedOpen(false); onReset(); };
  const activeFilterCount = countActiveDocumentFilters(values);
  const canReset = !isDefaultDocumentListFilters(draft) || !isDefaultDocumentListFilters(values);
  return (
    <form className="document-filters" onSubmit={submit}>
      <div className="document-filter-primary">
        <label className="document-filter-search">{searchContent ? "Tìm theo tên và nội dung tài liệu" : "Tìm theo tên tài liệu"}
          <input value={draft.query} onChange={(event) => set("query", event.target.value)} maxLength={300} placeholder={searchContent ? "Nhập tên hoặc nội dung cần tìm..." : "Nhập một phần tên tài liệu..."} />
        </label>
        <label className="document-filter-sort">Sắp xếp
          {searchContent && draft.query.trim()
            ? <select aria-label="Sắp xếp kết quả tìm kiếm" value="relevance" disabled><option value="relevance">Theo độ liên quan</option></select>
            : <select aria-label="Sắp xếp tài liệu" value={`${draft.sortBy}:${draft.sortOrder}`} onChange={(event) => setSort(event.target.value)}>
                <option value="created_at:desc">Mới tạo trước</option>
                <option value="title:asc">Tên A → Z</option>
                <option value="title:desc">Tên Z → A</option>
              </select>}
        </label>
        <div className="document-filter-toolbar">
          <button type="button" className="secondary document-filter-toggle" disabled={busy} aria-expanded={advancedOpen} aria-controls="document-advanced-filters" onClick={() => setAdvancedOpen((open) => !open)}>
            {advancedOpen ? "Đóng bộ lọc" : "Bộ lọc"}{activeFilterCount > 0 && <span className="document-filter-count" aria-label={`${activeFilterCount} điều kiện đang áp dụng`}>{activeFilterCount}</span>}
          </button>
          <button type="button" className="secondary" disabled={busy || !canReset} onClick={reset}>Xóa bộ lọc</button>
          <button type="submit" disabled={busy}>{busy ? "Đang áp dụng..." : "Áp dụng"}</button>
        </div>
      </div>
      {advancedOpen && <div id="document-advanced-filters" className="document-filter-advanced">
        <label>Phòng ban<select value={draft.departmentId} onChange={(event) => set("departmentId", event.target.value)}><option value="">Tất cả</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></label>
        <label>Danh mục<select value={draft.categoryId} onChange={(event) => set("categoryId", event.target.value)}><option value="">Tất cả</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></label>
        {showStatus && <label>Trạng thái<select value={draft.status} onChange={(event) => set("status", event.target.value)}><option value="">Tất cả</option><option value="PENDING">PENDING</option><option value="PROCESSING">PROCESSING</option><option value="READY">READY</option><option value="FAILED">FAILED</option></select></label>}
        <label>Loại tệp<select value={draft.fileTypeGroup} onChange={(event) => set("fileTypeGroup", event.target.value)}><option value="">Tất cả</option>{FILE_TYPE_FILTER_GROUPS.map((group) => <option key={group.id} value={group.id}>{group.fileTypes.join("/")}</option>)}</select></label>
      </div>}
      <span className="document-filter-status" aria-live="polite">{activeFilterCount > 0 ? `${activeFilterCount} điều kiện đang được áp dụng` : "Chưa áp dụng điều kiện lọc"}</span>
    </form>
  );
}
