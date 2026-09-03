"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { FileType, SearchMode, SearchResponse, SearchResultDto, StructuredDocumentDto, StructuredElementDto } from "@document-rag/contracts";
import AdminLayout from "../../components/AdminLayout";
import HighlightedText, { searchHighlightTerms } from "../../components/HighlightedText";
import { storeSearchNavigation, type SearchNavigationItem } from "../../components/SearchDocumentNavigation";
import UserLayout from "../../components/UserLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const pageSize = 10;
const searchFetchLimit = 100;

interface DisplayUnit {
  document: SearchResultDto;
  match: SearchResultDto | null;
  totalMatches: number;
}

function resultKey(result: SearchResultDto) {
  return result.chunk_id ?? `metadata:${result.document_id}`;
}

function compareMatchesBySource(left: SearchResultDto, right: SearchResultDto) {
  const leftPage = left.page_number ?? Number.MAX_SAFE_INTEGER;
  const rightPage = right.page_number ?? Number.MAX_SAFE_INTEGER;
  if (leftPage !== rightPage) return leftPage - rightPage;
  const leftRow = left.row_from ?? Number.MAX_SAFE_INTEGER;
  const rightRow = right.row_from ?? Number.MAX_SAFE_INTEGER;
  if (leftRow !== rightRow) return leftRow - rightRow;
  const leftChunk = left.chunk_index ?? Number.MAX_SAFE_INTEGER;
  const rightChunk = right.chunk_index ?? Number.MAX_SAFE_INTEGER;
  if (leftChunk !== rightChunk) return leftChunk - rightChunk;
  return (left.source_location ?? "").localeCompare(right.source_location ?? "", "vi", { numeric: true });
}

function elementText(element: StructuredElementDto) {
  if (element.text?.trim()) return element.text.trim();
  if (element.rows?.length) return element.rows.map((row) => row.join(" · ")).join("\n").trim();
  if (element.cells?.length) return element.cells.map((row) => row.map((cell) => cell.text).join(" · ")).join("\n").trim();
  return "";
}

function findExpandedContext(structured: StructuredDocumentDto | undefined, rawText: string, match: SearchResultDto, query: string) {
  const terms = searchHighlightTerms(query).map((term) => term.toLocaleLowerCase("vi"));
  const sourceIds = new Set(match.element_ids);
  const sourceElements = structured?.pages.flatMap((page) => page.elements).map((element) => ({
    ids: [element.id, ...(element.source_element_ids ?? [])],
    text: elementText(element),
  })).filter((element) => element.text) ?? [];
  const sourceIndexes = sourceElements.map((element, index) => element.ids.some((id) => sourceIds.has(id)) ? index : -1).filter((index) => index >= 0);
  const fallbackIndex = sourceElements.findIndex((element) => terms.some((term) => element.text.normalize("NFC").toLocaleLowerCase("vi").includes(term)));
  const matchedIndexes = sourceIndexes.length ? sourceIndexes : fallbackIndex >= 0 ? [fallbackIndex] : [];
  if (matchedIndexes.length) {
    const start = Math.max(0, Math.min(...matchedIndexes) - 1);
    const end = Math.min(sourceElements.length, Math.max(...matchedIndexes) + 2);
    return sourceElements.slice(start, end).map((element) => element.text).join("\n\n");
  }
  const rawParagraphs = rawText.split(/\n\s*\n/gu).map((paragraph) => paragraph.replace(/\s+/gu, " ").trim()).filter(Boolean);
  const rawIndex = rawParagraphs.findIndex((text) => terms.some((term) => text.normalize("NFC").toLocaleLowerCase("vi").includes(term)));
  if (rawIndex >= 0) return rawParagraphs.slice(Math.max(0, rawIndex - 1), rawIndex + 2).join("\n\n");
  return rawParagraphs[0] ?? match.excerpt;
}

function formatSectionName(result: SearchResultDto) {
  const title = result.section_title?.trim() || result.heading_path.at(-1)?.trim();
  if (!title) return null;
  if (!result.section_number || title.startsWith(result.section_number)) return title;
  return `${result.section_number} ${title}`;
}

function formatResultPage(result: SearchResultDto) {
  return result.page_number ? `Trang ${result.page_number}` : null;
}

export default function SearchPage() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin/");
  const Layout = isAdmin ? AdminLayout : UserLayout;
  const activePath = isAdmin ? "/admin/search" : "/search";
  const documentHref = (documentId: string) => `${isAdmin ? "/admin" : ""}/documents/${documentId}`;
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<SearchMode>("HYBRID");
  const [fileType, setFileType] = useState<FileType | "">("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [results, setResults] = useState<SearchResultDto[]>([]);
  const [meta, setMeta] = useState<SearchResponse["meta"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState<{ query: string; mode: SearchMode } | null>(null);
  const [expandedDocuments, setExpandedDocuments] = useState<Set<string>>(new Set());
  const [expandedMatches, setExpandedMatches] = useState<Set<string>>(new Set());
  const [fullParagraphs, setFullParagraphs] = useState<Record<string, string>>({});
  const [loadingMatch, setLoadingMatch] = useState<string | null>(null);
  const [documentPanel, setDocumentPanel] = useState<{ title: string; src: string } | null>(null);
  const [displayPage, setDisplayPage] = useState(1);
  const initializedFromHeader = useRef(false);
  const groupedResults = useMemo(() => {
    const groups = new Map<string, { document: SearchResultDto; matches: SearchResultDto[] }>();
    for (const result of results) {
      const existing = groups.get(result.document_id);
      if (existing) existing.matches.push(result);
      else groups.set(result.document_id, { document: result, matches: [result] });
    }
    return [...groups.values()].map((group) => ({ ...group, matches: [...group.matches].sort(compareMatchesBySource) }));
  }, [results]);
  const displayUnits = useMemo<DisplayUnit[]>(() => {
    const units: DisplayUnit[] = [];
    for (const group of groupedResults) {
      if (expandedDocuments.has(group.document.document_id)) {
        units.push(...group.matches.map((match) => ({ document: group.document, match, totalMatches: group.matches.length })));
      } else {
        units.push({ document: group.document, match: null, totalMatches: group.matches.length });
      }
    }
    return units;
  }, [expandedDocuments, groupedResults]);
  const totalDisplayPages = Math.max(1, Math.ceil(displayUnits.length / pageSize));
  const pagedGroups = useMemo(() => {
    const pageUnits = displayUnits.slice((displayPage - 1) * pageSize, displayPage * pageSize);
    const groups = new Map<string, { document: SearchResultDto; matches: SearchResultDto[]; totalMatches: number }>();
    for (const unit of pageUnits) {
      const existing = groups.get(unit.document.document_id);
      if (existing) {
        if (unit.match) existing.matches.push(unit.match);
      } else {
        groups.set(unit.document.document_id, { document: unit.document, matches: unit.match ? [unit.match] : [], totalMatches: unit.totalMatches });
      }
    }
    return [...groups.values()];
  }, [displayPage, displayUnits]);
  useEffect(() => {
    setDisplayPage((page) => Math.min(page, totalDisplayPages));
  }, [totalDisplayPages]);
  function openInDocument(match: SearchResultDto, baseHref: string) {
    if (!submittedSearch) return;
    const items: SearchNavigationItem[] = [{
      documentId: match.document_id,
      pageNumber: match.page_number,
      elementIds: match.element_ids,
      highlight: submittedSearch.query
    }];
    const contextId = storeSearchNavigation(items);
    setDocumentPanel({ title: match.title, src: `${baseHref}?${new URLSearchParams({ embedded: "viewer", searchContext: contextId, match: "0" })}` });
  }

  function toggleDocument(documentId: string) {
    setExpandedDocuments((current) => {
      const next = new Set(current);
      if (next.has(documentId)) next.delete(documentId); else next.add(documentId);
      return next;
    });
  }

  async function toggleFullParagraph(match: SearchResultDto) {
    const key = resultKey(match);
    if (expandedMatches.has(key)) {
      setExpandedMatches((current) => { const next = new Set(current); next.delete(key); return next; });
      return;
    }
    if (!fullParagraphs[key]) {
      setLoadingMatch(key);
      try {
        const token = sessionStorage.getItem("access_token") ?? "";
        const response = await fetch(`${apiBase}/documents/${match.document_id}/text`, { headers: { authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error();
        const body = await response.json() as { data: { text?: string; structured?: StructuredDocumentDto } };
        setFullParagraphs((current) => ({ ...current, [key]: findExpandedContext(body.data.structured, body.data.text ?? "", match, submittedSearch?.query ?? "") }));
      } catch {
        setError("Không thể tải đầy đủ đoạn nội dung này.");
        return;
      } finally {
        setLoadingMatch(null);
      }
    }
    setExpandedMatches((current) => new Set(current).add(key));
  }

  async function runSearch(queryOverride?: string) {
    const normalized = (queryOverride ?? query).trim();
    if (!normalized) return;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ query: normalized, mode, page: "1", limit: String(searchFetchLimit) });
      if (fileType) params.set("file_type", fileType);
      const token = sessionStorage.getItem("access_token") ?? "";
      const response = await fetch(`${apiBase}/search?${params}`, { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: { code?: string } } | null;
        throw new Error(body?.error?.code === "DEPENDENCY_UNAVAILABLE" ? "Dịch vụ tìm kiếm ngữ nghĩa đang tạm thời không khả dụng. Bạn có thể thử chế độ từ khóa." : "Không thể thực hiện tìm kiếm.");
      }
      const body = await response.json() as SearchResponse;
      setResults(body.data);
      setMeta(body.meta);
      setSubmittedSearch({ query: normalized, mode });
      setExpandedDocuments(new Set(body.data.map((result) => result.document_id)));
      setDisplayPage(1);
      setExpandedMatches(new Set());
      setFullParagraphs({});
      setDocumentPanel(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể thực hiện tìm kiếm.");
      setResults([]);
      setMeta(null);
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (initializedFromHeader.current) return;
    initializedFromHeader.current = true;
    const initialQuery = new URLSearchParams(window.location.search).get("query")?.trim();
    if (!initialQuery) return;
    setQuery(initialQuery);
    void runSearch(initialQuery);
    // The header query is consumed once when this page is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    void runSearch();
  }

  return (
    <Layout
      title="Tìm kiếm nội dung tài liệu"
      activePath={activePath}
      headerContent={(
        <form onSubmit={submit} style={{ display: "flex", alignItems: "center", gap: "10px", width: "min(760px, 100%)" }}>
          <input aria-label="Nội dung cần tìm" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={1000} required placeholder="Nhập từ khóa hoặc câu hỏi…" style={{ flex: 1, minWidth: 0, width: "auto", margin: 0, padding: "10px 12px", background: "#0f172a", border: "1px solid #475569", borderRadius: "6px", color: "white" }} />
          <button type="button" className="btn-secondary" style={{ flexShrink: 0, width: "auto", marginTop: 0 }} aria-expanded={advancedOpen} aria-controls="advanced-search-options" onClick={() => setAdvancedOpen((open) => !open)}>{advancedOpen ? "Ẩn bớt" : "Thêm"}</button>
          <button className="btn-action" style={{ flexShrink: 0, width: "auto", marginTop: 0 }} disabled={busy || !query.trim()}>{busy ? "Đang tìm…" : "Tìm kiếm"}</button>
        </form>
      )}
    >
      {advancedOpen && <div id="advanced-search-options" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 220px))", gap: "12px", marginBottom: "28px", padding: "16px 20px", border: "1px solid #334155", borderRadius: "12px", background: "#1e293b" }}>
          <label style={{ margin: 0, color: "#cbd5e1" }}>Chế độ
            <select value={mode} onChange={(event) => setMode(event.target.value as SearchMode)} style={{ marginTop: "7px", background: "#0f172a", borderColor: "#475569", color: "white" }}>
              <option value="HYBRID">Kết hợp</option><option value="KEYWORD">Từ khóa</option><option value="SEMANTIC">Ngữ nghĩa</option>
            </select>
          </label>
          <label style={{ margin: 0, color: "#cbd5e1" }}>Loại tệp
            <select value={fileType} onChange={(event) => setFileType(event.target.value as FileType | "")} style={{ marginTop: "7px", background: "#0f172a", borderColor: "#475569", color: "white" }}>
              <option value="">Tất cả</option><option value="PDF">PDF</option><option value="DOCX">DOCX</option><option value="DOC">DOC</option><option value="XLS">XLS</option><option value="XLSX">XLSX</option>
            </select>
          </label>
        </div>}

      {error && <p role="alert" style={{ padding: "12px", color: "#f87171", background: "rgba(239,68,68,.1)", border: "1px solid #991b1b", borderRadius: "8px" }}>{error}</p>}
      {!busy && meta?.total === 0 && <p style={{ color: "#94a3b8" }}>Không tìm thấy nội dung phù hợp trong các tài liệu bạn được phép truy cập.</p>}
      {meta && meta.total_documents > 0 && <p aria-live="polite" style={{ color: "#cbd5e1", margin: "0 0 16px" }}>Tìm thấy <strong style={{ color: "white" }}>{meta.total_documents}</strong> tài liệu phù hợp.</p>}
      <div className={documentPanel ? "search-workspace search-workspace--split" : "search-workspace"}>
      <div style={{ display: "grid", gap: "14px", minWidth: 0 }}>
        {pagedGroups.map(({ document, matches, totalMatches }) => (
          <article key={document.document_id} style={{ padding: "18px", border: "1px solid #475569", borderRadius: "12px", background: "#1e293b" }}>
            <button type="button" aria-expanded={expandedDocuments.has(document.document_id)} onClick={() => toggleDocument(document.document_id)} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "start", gap: "16px", padding: 0, border: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer" }}>
              <span>
                <span style={{ display: "block", color: "#94a3b8", fontSize: ".78rem", marginBottom: "5px" }}>Tên tài liệu</span>
                <span style={{ display: "block", color: "#f8fafc", fontWeight: 700, fontSize: "1.08rem" }}>{document.title}</span>
                <span style={{ display: "block", color: "#94a3b8", fontSize: ".8rem", marginTop: "6px" }}>{totalMatches} vị trí khớp</span>
              </span>
              <span aria-hidden="true" style={{ color: "#cbd5e1", fontSize: "1.2rem" }}>{expandedDocuments.has(document.document_id) ? "−" : "+"}</span>
            </button>
            {expandedDocuments.has(document.document_id) && <div style={{ display: "grid", gap: "18px", marginTop: "20px" }}>
              {matches.map((match) => {
                const key = resultKey(match);
                const sectionName = formatSectionName(match);
                const page = formatResultPage(match);
                const baseHref = documentHref(match.document_id);
                const expanded = expandedMatches.has(key);
                const paragraph = expanded ? fullParagraphs[key] : match.excerpt;
                return <section key={key} style={{ paddingTop: "18px", borderTop: "1px solid #334155" }}>
                  {sectionName && <div style={{ marginBottom: "10px" }}>
                    <div style={{ color: "#94a3b8", fontSize: ".78rem", marginBottom: "3px" }}>Tên mục</div>
                    <div style={{ color: "#cbd5e1", fontSize: ".9rem" }}>{sectionName}</div>
                  </div>}
                  {page && <div style={{ marginBottom: "10px" }}>
                    <div style={{ color: "#94a3b8", fontSize: ".78rem", marginBottom: "3px" }}>Trang</div>
                    <div style={{ color: "#cbd5e1", fontSize: ".9rem" }}>{page}</div>
                  </div>}
                  <div style={{ color: "#94a3b8", fontSize: ".78rem", marginBottom: "5px" }}>Đoạn nội dung khớp</div>
                  {match.match_type === "CHUNK" ? <button type="button" disabled={loadingMatch === key} aria-expanded={expanded} onClick={() => void toggleFullParagraph(match)} style={{ display: "block", width: "100%", maxWidth: "74ch", padding: "12px 14px", border: "1px solid #475569", borderRadius: "8px", background: "#0f172a", color: "#e2e8f0", font: "inherit", textAlign: "left", cursor: loadingMatch === key ? "wait" : "pointer" }}>
                    <span style={{ display: "block", whiteSpace: "pre-wrap", fontSize: ".98rem", lineHeight: 1.7 }}>&quot;<HighlightedText text={paragraph ?? match.excerpt} query={submittedSearch?.query ?? ""} enabled={submittedSearch?.mode !== "SEMANTIC"} />&quot;</span>
                    <span style={{ display: "block", marginTop: "8px", color: "#93c5fd", fontSize: ".78rem", fontWeight: 600 }}>{loadingMatch === key ? "Đang tải chi tiết đoạn…" : expanded ? "Nhấn để thu gọn chi tiết" : "Nhấn để xem chi tiết đoạn"}</span>
                  </button> : <p style={{ color: "#e2e8f0", fontSize: ".98rem", lineHeight: 1.7, margin: 0, maxWidth: "74ch" }}>&quot;<HighlightedText text={match.excerpt} query={submittedSearch?.query ?? ""} enabled={submittedSearch?.mode !== "SEMANTIC"} />&quot;</p>}
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "14px" }}>
                    <a href={baseHref} className="btn-secondary" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }} onClick={(event) => {
                      event.preventDefault();
                      openInDocument(match, baseHref);
                    }}>Mở trong tài liệu</a>
                  </div>
                </section>;
              })}
            </div>}
          </article>
        ))}
      </div>
      {documentPanel && <section aria-label="Tài liệu đang mở" style={{ position: "sticky", top: "16px", minWidth: 0, width: "100%", border: "1px solid #475569", borderRadius: "12px", overflow: "hidden", background: "#0f172a" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", padding: "12px 14px", borderBottom: "1px solid #334155" }}>
          <strong style={{ color: "#f8fafc", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{documentPanel.title}</strong>
          <button type="button" className="btn-secondary" onClick={() => setDocumentPanel(null)}>Đóng</button>
        </div>
        <iframe key={documentPanel.src} src={documentPanel.src} title={`Nội dung ${documentPanel.title}`} style={{ display: "block", width: "100%", height: "75vh", border: 0, background: "#0f172a" }} />
      </section>}
      </div>
      {results.length > 0 && <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "12px", marginTop: "24px" }}>
        <button className="btn-secondary" disabled={busy || displayPage <= 1} onClick={() => setDisplayPage((page) => Math.max(1, page - 1))}>Trang trước</button>
        <span style={{ color: "#cbd5e1" }}>Trang {displayPage}/{totalDisplayPages}</span>
        <button className="btn-secondary" disabled={busy || displayPage >= totalDisplayPages} onClick={() => setDisplayPage((page) => Math.min(totalDisplayPages, page + 1))}>Trang sau</button>
      </div>}
    </Layout>
  );
}
