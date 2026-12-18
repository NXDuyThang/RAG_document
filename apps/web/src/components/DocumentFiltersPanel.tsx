// Lucian UX/UI Prompt #305 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#305
"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { FILE_TYPE_FILTER_GROUPS } from "@document-rag/contracts";
import AnimatedIcon from "./AnimatedIcon";
import { countDocumentFilterFacets, emptyDocumentListFilters, shouldShowDocumentFilterReset, type DocumentListFilterValues } from "./documentListFilters";
import "./lucian-document-filters.css";

interface Option { id: string; name: string; code: string }

const mobileFilterQuery = "(max-width: 760px)";
const statusLabels = { PENDING: "Chờ xử lý", PROCESSING: "Đang xử lý", READY: "Sẵn sàng", FAILED: "Xử lý lỗi" };
const personalLabels = { recent: "Tài liệu gần đây", bookmarks: "Tài liệu đã đánh dấu" };

export default function DocumentFiltersPanel({ values, departments, categories, showStatus, searchContent, busy, searchInput, total, onApply, onReset }: {
  values: DocumentListFilterValues; departments: Option[]; categories: Option[];
  showStatus?: boolean; searchContent?: boolean; busy: boolean; searchInput: RefObject<HTMLInputElement>;
  total?: number;
  onApply: (values: DocumentListFilterValues) => void; onReset: () => void;
}) {
  const [draft, setDraft] = useState(values);
  const [mode, setMode] = useState<"inline" | "dialog" | null>(null);
  const fieldsId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previousDraft = useRef(values);
  useEffect(() => setDraft(values), [values]);

  useEffect(() => {
    if (!mode) return;
    const media = window.matchMedia(mobileFilterQuery);
    const closeOnResize = () => {
      if (mode === "dialog") setDraft(previousDraft.current);
      setMode(null);
      trigger.current?.focus();
    };
    media.addEventListener("change", closeOnResize);
    return () => media.removeEventListener("change", closeOnResize);
  }, [mode]);

  useEffect(() => {
    const sheet = dialog.current;
    const opener = trigger.current;
    if (mode !== "dialog" || !sheet) return;
    const overflow = document.body.style.overflow;
    sheet.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      sheet.close();
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [mode]);

  function toggleFilters() {
    if (mode) {
      setMode(null);
      return;
    }
    previousDraft.current = draft;
    setMode(window.matchMedia(mobileFilterQuery).matches ? "dialog" : "inline");
  }

  function cancelSheet() {
    setDraft(previousDraft.current);
    setMode(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (mode === "dialog") setMode(null);
    onApply(draft);
  }

  const set = (key: keyof DocumentListFilterValues, value: string) => setDraft(current => ({ ...current, [key]: value }));
  const setSort = (value: string) => {
    const [sortBy, sortOrder] = value.split(":") as [DocumentListFilterValues["sortBy"], DocumentListFilterValues["sortOrder"]];
    setDraft(current => ({ ...current, sortBy, sortOrder }));
  };
  const reset = () => { setDraft(emptyDocumentListFilters); setMode(null); onReset(); };
  const activeCount = countDocumentFilterFacets(values);
  const draftCount = countDocumentFilterFacets(draft);
  const facets = [
    { key: "personalView", value: values.personalView && personalLabels[values.personalView] },
    { key: "departmentId", value: departments.find(item => item.id === values.departmentId)?.name },
    { key: "categoryId", value: categories.find(item => item.id === values.categoryId)?.name },
    { key: "status", value: statusLabels[values.status as keyof typeof statusLabels] },
    { key: "fileTypeGroup", value: FILE_TYPE_FILTER_GROUPS.find(group => group.id === values.fileTypeGroup)?.label },
  ] as const;

  const fields = <div className="document-filter-advanced">
    <label>Hiển thị<select value={draft.personalView} onChange={event => setDraft({ ...emptyDocumentListFilters, personalView: event.target.value as DocumentListFilterValues["personalView"] })}><option value="">Tất cả tài liệu</option><option value="recent">{personalLabels.recent}</option><option value="bookmarks">{personalLabels.bookmarks}</option></select></label>
    <label>Phòng ban<select value={draft.departmentId} disabled={Boolean(draft.personalView)} onChange={event => set("departmentId", event.target.value)}><option value="">Tất cả</option>{departments.map(item => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></label>
    <label>Danh mục<select value={draft.categoryId} disabled={Boolean(draft.personalView)} onChange={event => set("categoryId", event.target.value)}><option value="">Tất cả</option>{categories.map(item => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></label>
    {showStatus && <label>Trạng thái<select value={draft.status} disabled={Boolean(draft.personalView)} onChange={event => set("status", event.target.value)}><option value="">Tất cả</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
    <label>Loại tệp<select value={draft.fileTypeGroup} disabled={Boolean(draft.personalView)} onChange={event => set("fileTypeGroup", event.target.value)}><option value="">Tất cả</option>{FILE_TYPE_FILTER_GROUPS.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}</select></label>
  </div>;

  return <form className="document-filters ux u305" onSubmit={submit}>
    <div className="document-filter-primary">
      <label className="document-filter-search">{searchContent ? "Tìm theo tên và nội dung tài liệu" : "Tìm theo tên tài liệu"}
        <input ref={searchInput} value={draft.query} onChange={event => set("query", event.target.value)} maxLength={300} disabled={Boolean(draft.personalView)} placeholder={searchContent ? "Nhập tên hoặc nội dung cần tìm..." : "Nhập một phần tên tài liệu..."} />
      </label>
      <label className="document-filter-sort">Sắp xếp
        {searchContent && draft.query.trim()
          ? <select aria-label="Sắp xếp kết quả tìm kiếm" value="relevance" disabled><option value="relevance">Theo độ liên quan</option></select>
          : <select aria-label="Sắp xếp tài liệu" value={`${draft.sortBy}:${draft.sortOrder}`} disabled={Boolean(draft.personalView)} onChange={event => setSort(event.target.value)}>
            <option value="created_at:desc">Mới tạo trước</option><option value="title:asc">Tên A → Z</option><option value="title:desc">Tên Z → A</option>
          </select>}
      </label>
      <div className="document-filter-toolbar">
        <button ref={trigger} type="button" className="secondary document-filter-toggle" aria-expanded={Boolean(mode)} aria-controls={mode ? fieldsId : undefined} onClick={toggleFilters}>
          {mode === "inline" ? "Đóng bộ lọc" : "Bộ lọc"}{activeCount > 0 && <span className="document-filter-count" aria-label={`${activeCount} điều kiện đang áp dụng`}>{activeCount}</span>}
        </button>
        {shouldShowDocumentFilterReset(draft, values) && <button type="button" className="secondary" disabled={busy} onClick={reset}>Xóa bộ lọc</button>}
        <button type="submit" disabled={busy}>{showStatus && <AnimatedIcon name="search" size={17} />}{busy ? "Đang áp dụng..." : "Áp dụng"}</button>
      </div>
    </div>
    {mode === "inline" && <div id={fieldsId}>{fields}</div>}
    {mode === "dialog" && <dialog ref={dialog} id={fieldsId} className="u305-sh" aria-labelledby={`${fieldsId}-title`}
      onCancel={event => { event.preventDefault(); cancelSheet(); }}>
      <div className="u305-gr" aria-hidden="true" />
      <header><h2 id={`${fieldsId}-title`}>Bộ lọc tài liệu</h2><button type="button" className="secondary u305-rs" onClick={cancelSheet}>Hủy</button></header>
      {fields}
      <footer>
        <p role="status">{draftCount > 0 ? `${draftCount} điều kiện đã chọn` : "Chưa chọn điều kiện lọc"}</p>
        {total !== undefined && <p className="u305-total">Kết quả hiện tại: {total.toLocaleString("vi-VN")} tài liệu</p>}
        <button type="submit" className="u305-ap" disabled={busy}>Áp dụng</button>
      </footer>
    </dialog>}
    {activeCount > 0 && <div className="u305-ac" role="group" aria-label="Bộ lọc đang áp dụng">
      {facets.map(({ key, value }) => value && <button key={key} type="button" disabled={busy} aria-label={`Bỏ lọc ${value}`} onClick={() => { trigger.current?.focus(); onApply({ ...values, [key]: "" }); }}>{value}<span aria-hidden="true">×</span></button>)}
    </div>}
  </form>;
}
