"use client";

import AnimatedIcon from "./AnimatedIcon";
import type { FormEvent, ReactNode } from "react";
import { useEffect, useState } from "react";
import { documentHighlightQuery, searchDocumentSources, type DocumentKeywordMatch, type DocumentSearchResult, type DocumentSearchSource } from "./documentSearchQuery";

export default function DocumentContentSearch({ contentReady, documentTitle, sources, onSearch, allowResultExpansion = true, children }: {
  contentReady: boolean;
  documentTitle: string;
  sources: DocumentSearchSource[];
  onSearch: (highlightQuery: string) => void;
  allowResultExpansion?: boolean;
  children: ReactNode;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [match, setMatch] = useState<DocumentKeywordMatch>("RELATIVE");
  const [submitted, setSubmitted] = useState("");
  const [results, setResults] = useState<DocumentSearchResult[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedResults, setExpandedResults] = useState<Set<number>>(new Set());

  function focusResult(requestedIndex: number, items = results) {
    if (!items.length) return;
    const index = (requestedIndex + items.length) % items.length;
    setActiveIndex(index);
    const result = items[index];
    const scope = document.querySelector<HTMLElement>("[data-document-search-content]");
    const source = Array.from(scope?.querySelectorAll<HTMLElement>("[data-source-element-ids]") ?? []).find((element) => {
      const ids = element.dataset.sourceElementIds?.split(" ") ?? [];
      return result?.elementIds.some((id) => ids.includes(id));
    });
    const page = result?.pageNumber ? scope?.querySelector<HTMLElement>(`[data-source-page="${result.pageNumber}"]`) : null;
    (source ?? page ?? scope)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  useEffect(() => {
    if (!submitted || !contentReady || !results.length) return;
    const frame = requestAnimationFrame(() => focusResult(0, results));
    return () => cancelAnimationFrame(frame);
    // Results are a snapshot of the submitted query; focus only after the highlighted reader has rendered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentReady, submitted, results]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const highlightQuery = documentHighlightQuery(query, match);
    if (!highlightQuery) return;
    const nextResults = searchDocumentSources(sources, query, match);
    setSubmitted(highlightQuery);
    setResults(nextResults);
    setActiveIndex(0);
    setExpandedResults(new Set());
    onSearch(highlightQuery);
  }

  function clear() {
    setQuery(""); setSubmitted(""); setResults([]); setActiveIndex(0); setExpandedResults(new Set()); onSearch("");
  }

  return <section className="document-content-search" aria-label="Tìm trong tài liệu">
    <button type="button" className="find-in-document" aria-expanded={searchOpen} onClick={() => setSearchOpen(value => !value)}>
      <AnimatedIcon name="search" size={18}/>{searchOpen ? "Thu gọn tìm kiếm" : "Tìm trong tài liệu"}
    </button>
    <form hidden={!searchOpen} onSubmit={submit}>
      <label className="document-content-search-query">Tìm trong tài liệu
        <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={1000} placeholder="Nhập từ khóa trong nội dung..." />
      </label>
      <label>Kiểu khớp
        <select value={match} onChange={(event) => setMatch(event.target.value as DocumentKeywordMatch)}>
          <option value="RELATIVE">Tương đối (khớp từng từ)</option>
          <option value="EXACT">Tuyệt đối (khớp nguyên cụm)</option>
        </select>
      </label>
      <button type="submit" disabled={!query.trim()} aria-label="Tìm kiếm" title="Tìm kiếm"><AnimatedIcon name="search" size={19}/></button>
      {submitted && <button type="button" className="secondary" onClick={clear} aria-label="Xóa tìm kiếm" title="Xóa tìm kiếm"><AnimatedIcon name="close" size={19}/></button>}
    </form>

    {submitted ? <div className="document-search-workspace">
      <div className="document-search-results">
        <>
          <div className="document-search-summary" aria-live="polite">
            <strong>{results.length} vị trí phù hợp</strong>
          </div>
          {results.length > 0 && <div className="document-search-document-title">{documentTitle}</div>}
          {results.length === 0 && <p className="document-search-empty">Không tìm thấy nội dung phù hợp.</p>}
          <div className="document-search-result-list">
            {results.map((result, index) => {
              const expanded = expandedResults.has(index);
              return <article key={`${result.pageNumber ?? "raw"}:${result.elementIds.join(":")}:${index}`} className={index === activeIndex ? "active" : ""}>
                <button type="button" className="document-search-result-open" onClick={() => focusResult(index)}>
                  <span className="document-search-result-meta">
                    <strong>{result.sectionName ?? "Nội dung tài liệu"}</strong>
                    {result.pageNumber && <span>Trang {result.pageNumber}</span>}
                  </span>
                  <span className="document-search-result-excerpt">“{expanded ? result.text : result.excerpt}”</span>
                </button>
                {allowResultExpansion && <button type="button" className="document-search-result-expand" aria-expanded={expanded} onClick={() => setExpandedResults((current) => {
                  const next = new Set(current);
                  if (next.has(index)) next.delete(index); else next.add(index);
                  return next;
                })}>{expanded ? "Thu gọn" : "Mở rộng"}</button>}
              </article>;
            })}
          </div>
          {results.length > 1 && <div className="document-content-search-navigation">
            <button type="button" className="secondary" onClick={() => focusResult(activeIndex - 1)} aria-label="Kết quả trước" title="Kết quả trước"><AnimatedIcon name="arrow" direction="left" size={18}/></button>
            <span>{activeIndex + 1}/{results.length}</span>
            <button type="button" className="secondary" onClick={() => focusResult(activeIndex + 1)} aria-label="Kết quả sau" title="Kết quả sau"><AnimatedIcon name="arrow" size={18}/></button>
          </div>}
        </>
      </div>
      <div data-document-search-content className="document-search-reader">{children}</div>
    </div> : <div data-document-search-content className="document-search-reader document-search-reader--full">{children}</div>}
  </section>;
}
