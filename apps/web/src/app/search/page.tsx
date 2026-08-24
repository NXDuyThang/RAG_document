"use client";

import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import type { FileType, SearchMode, SearchResponse, SearchResultDto } from "@document-rag/contracts";
import AdminLayout from "../../components/AdminLayout";
import HighlightedText from "../../components/HighlightedText";
import UserLayout from "../../components/UserLayout";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const pageSize = 10;

function formatSourceLocation(sourceLocation: string | null, pageNumber: number | null) {
  const location = sourceLocation?.trim();
  if (!location) return null;

  const pageLocation = location.match(/^page:(\d+)$/i);
  if (pageLocation) return pageNumber ? null : `Trang ${pageLocation[1]}`;

  const paragraphLocation = location.match(/^paragraph:(\d+)$/i);
  if (paragraphLocation) return `Đoạn ${paragraphLocation[1]}`;

  const sheetLocation = location.match(/^sheet:(.+)$/i);
  if (sheetLocation) return `Trang tính ${sheetLocation[1]}`;

  return location;
}

function resultKey(result: SearchResultDto) {
  return result.chunk_id ?? `metadata:${result.document_id}`;
}

function formatProvenance(result: SearchResultDto) {
  const sourceLocation = formatSourceLocation(result.source_location, result.page_number);
  const section = result.section_number ? `Mục ${result.section_number}` : result.heading_path.at(-1) ?? null;
  const spreadsheet = result.sheet_name ? `Trang tính ${result.sheet_name}${result.range ? ` · ${result.range}` : ""}${result.row_from ? ` · dòng ${result.row_from}${result.row_to && result.row_to !== result.row_from ? `–${result.row_to}` : ""}` : ""}` : null;
  return [result.page_number ? `Trang ${result.page_number}` : null, section, spreadsheet ?? sourceLocation].filter(Boolean).join(" · ");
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
  const [results, setResults] = useState<SearchResultDto[]>([]);
  const [meta, setMeta] = useState<SearchResponse["meta"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState<{ query: string; mode: SearchMode } | null>(null);
  const [previewMatch, setPreviewMatch] = useState<SearchResultDto | null>(null);
  const [detailMatchKey, setDetailMatchKey] = useState<string | null>(null);
  const groupedResults = useMemo(() => {
    const groups = new Map<string, { document: SearchResultDto; matches: SearchResultDto[] }>();
    for (const result of results) {
      const existing = groups.get(result.document_id);
      if (existing) existing.matches.push(result);
      else groups.set(result.document_id, { document: result, matches: [result] });
    }
    return [...groups.values()];
  }, [results]);

  async function runSearch(page: number) {
    const normalized = query.trim();
    if (!normalized) return;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ query: normalized, mode, page: String(page), limit: String(pageSize) });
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
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể thực hiện tìm kiếm.");
      setResults([]);
      setMeta(null);
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void runSearch(1);
  }

  return (
    <Layout title="Tìm kiếm nội dung tài liệu" count={meta?.total} activePath={activePath}>
      <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "minmax(280px, 1fr) 170px 140px auto", gap: "12px", alignItems: "end", marginBottom: "28px", padding: "20px", border: "1px solid #334155", borderRadius: "12px", background: "#1e293b" }}>
        <label style={{ margin: 0, color: "#cbd5e1" }}>Nội dung cần tìm
          <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={1000} required placeholder="Nhập từ khóa hoặc câu hỏi…" style={{ marginTop: "7px", background: "#0f172a", borderColor: "#475569", color: "white" }} />
        </label>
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
        <button className="btn-action" disabled={busy || !query.trim()}>{busy ? "Đang tìm…" : "Tìm kiếm"}</button>
      </form>

      {error && <p role="alert" style={{ padding: "12px", color: "#f87171", background: "rgba(239,68,68,.1)", border: "1px solid #991b1b", borderRadius: "8px" }}>{error}</p>}
      {!busy && meta?.total === 0 && <p style={{ color: "#94a3b8" }}>Không tìm thấy nội dung phù hợp trong các tài liệu bạn được phép truy cập.</p>}
      {meta && meta.total_matches > 0 && <p style={{ color: "#cbd5e1", margin: "0 0 16px" }}>
        Tìm thấy <strong style={{ color: "white" }}>{meta.total_matches}</strong> kết quả phù hợp trong <strong style={{ color: "white" }}>{meta.total_documents}</strong> tài liệu.
        {meta.total_occurrences > 0 && <> Có <strong style={{ color: "white" }}>{meta.total_occurrences}</strong> lần xuất hiện literal trong toàn bộ các đoạn bạn được phép truy cập.</>}
      </p>}
      <div style={{ display: "grid", gap: "14px" }}>
        {groupedResults.map(({ document, matches }) => {
          const chunkCount = matches.filter((match) => match.match_type === "CHUNK").length;
          const metadataCount = matches.length - chunkCount;
          return <article key={document.document_id} style={{ padding: "24px 4px 8px", borderTop: "1px solid #64748b" }}>
            <a href={documentHref(document.document_id)} style={{ color: "#f8fafc", fontWeight: 700, fontSize: "1.08rem", textDecoration: "none" }}>{document.title}</a>
            {document.document_code && <div style={{ color: "#cbd5e1", fontSize: ".88rem", marginTop: "4px" }}>{document.document_code}</div>}
            {(document.version || chunkCount > 1 || metadataCount > 0) && <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", color: "#94a3b8", fontSize: ".78rem", marginTop: "7px" }}>
              {document.version && <span>Phiên bản {document.version}</span>}
              {chunkCount > 1 && <span>{chunkCount} đoạn nội dung</span>}
              {metadataCount > 0 && <span>{metadataCount} kết quả từ thông tin tài liệu</span>}
            </div>}
            <div style={{ display: "grid", gap: "18px", marginTop: "20px" }}>
              {matches.map((match) => {
                const matchKey = resultKey(match);
                const provenance = formatProvenance(match);
                const detailsVisible = detailMatchKey === matchKey;
                return <section key={matchKey}>
                  <div style={{ color: "#cbd5e1", fontSize: ".82rem", marginBottom: "10px" }}>
                    {provenance || (match.match_type === "METADATA" ? "Thông tin tài liệu" : "Đoạn tài liệu")}
                  </div>
                  <p style={{ color: "#e2e8f0", fontSize: ".98rem", lineHeight: 1.7, margin: 0, maxWidth: "74ch" }}>
                    &quot;<HighlightedText text={match.excerpt} query={submittedSearch?.query ?? ""} enabled={submittedSearch?.mode !== "SEMANTIC"} />&quot;
                  </p>
                  {match.occurrence_count > 0 && <div style={{ color: "#94a3b8", fontSize: ".78rem", marginTop: "8px" }}>{match.occurrence_count} lần xuất hiện trong đoạn</div>}
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "14px" }}>
                    <button type="button" className="btn-secondary" onClick={() => setPreviewMatch(match)}>Xem đoạn</button>
                    <a href={documentHref(match.document_id)} className="btn-secondary" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Mở trong tài liệu</a>
                    <button type="button" className="btn-secondary" aria-expanded={detailsVisible} onClick={() => setDetailMatchKey(detailsVisible ? null : matchKey)}>Chi tiết đoạn</button>
                  </div>
                  {detailsVisible && <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 14px", margin: "14px 0 0", padding: "12px 14px", borderLeft: "2px solid #475569", color: "#cbd5e1", fontSize: ".82rem" }}>
                    <dt style={{ color: "#94a3b8" }}>Loại kết quả</dt><dd style={{ margin: 0 }}>{match.match_type === "CHUNK" ? "Đoạn nội dung" : "Thông tin tài liệu"}</dd>
                    <dt style={{ color: "#94a3b8" }}>Vị trí</dt><dd style={{ margin: 0 }}>{provenance || "Không có thông tin vị trí"}</dd>
                    {match.section_title && <><dt style={{ color: "#94a3b8" }}>Tên mục</dt><dd style={{ margin: 0 }}>{match.section_title}</dd></>}
                    {match.content_type && <><dt style={{ color: "#94a3b8" }}>Loại nội dung</dt><dd style={{ margin: 0 }}>{match.content_type}</dd></>}
                    {match.chunk_index !== null && <><dt style={{ color: "#94a3b8" }}>Thứ tự đoạn</dt><dd style={{ margin: 0 }}>{match.chunk_index + 1}</dd></>}
                    {(match.word_count ?? match.token_count) !== null && <><dt style={{ color: "#94a3b8" }}>Số từ</dt><dd style={{ margin: 0 }}>{match.word_count ?? match.token_count}</dd></>}
                    {match.content_revision !== null && <><dt style={{ color: "#94a3b8" }}>Phiên bản nội dung</dt><dd style={{ margin: 0 }}>{match.content_revision}</dd></>}
                    {match.element_ids.length > 0 && <><dt style={{ color: "#94a3b8" }}>Phần tử nguồn</dt><dd style={{ margin: 0 }}>{match.element_ids.length}</dd></>}
                  </dl>}
                </section>;
              })}
            </div>
          </article>;
        })}
      </div>
      {meta && meta.total_pages > 1 && <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "12px", marginTop: "24px" }}>
        <button className="btn-secondary" disabled={busy || meta.page <= 1} onClick={() => void runSearch(meta.page - 1)}>Trang trước</button>
        <span style={{ color: "#cbd5e1" }}>Trang {meta.page}/{meta.total_pages}</span>
        <button className="btn-secondary" disabled={busy || meta.page >= meta.total_pages} onClick={() => void runSearch(meta.page + 1)}>Trang sau</button>
      </div>}
      {previewMatch && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewMatch(null); }} style={{ position: "fixed", inset: 0, zIndex: 20, display: "grid", placeItems: "center", padding: "24px", background: "rgba(2, 6, 23, .76)" }}>
        <section role="dialog" aria-modal="true" aria-labelledby="search-preview-title" style={{ width: "min(680px, 100%)", padding: "24px", border: "1px solid #475569", borderRadius: "12px", background: "#1e293b", boxShadow: "0 24px 70px rgba(0,0,0,.45)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "20px", alignItems: "start" }}>
            <div>
              <h3 id="search-preview-title" style={{ color: "#f8fafc", fontSize: "1.08rem", margin: 0 }}>{previewMatch.title}</h3>
              {previewMatch.document_code && <div style={{ color: "#cbd5e1", fontSize: ".88rem", marginTop: "4px" }}>{previewMatch.document_code}</div>}
            </div>
            <button type="button" className="btn-secondary" aria-label="Đóng bản xem đoạn" onClick={() => setPreviewMatch(null)}>Đóng</button>
          </div>
          <div style={{ color: "#cbd5e1", fontSize: ".82rem", margin: "22px 0 10px" }}>{formatProvenance(previewMatch) || "Đoạn tài liệu"}</div>
          <p style={{ color: "#e2e8f0", lineHeight: 1.75, margin: 0 }}>&quot;<HighlightedText text={previewMatch.excerpt} query={submittedSearch?.query ?? ""} enabled={submittedSearch?.mode !== "SEMANTIC"} />&quot;</p>
          <a href={documentHref(previewMatch.document_id)} className="btn-action" style={{ display: "inline-flex", marginTop: "22px", alignItems: "center", textDecoration: "none" }}>Mở trong tài liệu</a>
        </section>
      </div>}
    </Layout>
  );
}
