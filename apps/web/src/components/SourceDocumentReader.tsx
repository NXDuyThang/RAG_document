"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { safePdfReadingLink, type PdfReadingLink } from "./pdfReadingLinks";
import type { StructuredPageDto } from "@document-rag/contracts";

const PaginatedPdfViewer = dynamic(() => import("./PaginatedPdfViewer"), { ssr: false });

interface Props {
  apiBase: string; documentId: string; token: string; title: string;
  revision?: number; fallback: ReactNode; embedded?: boolean;
  links?: PdfReadingLink[]; highlight?: string; sourcePages?: StructuredPageDto[]; focusPage?: number;
}

/** Physical source pages, independent of the text/chunks used by RAG. */
export default function SourceDocumentReader({ apiBase, documentId, token, title, revision = 0, fallback, embedded, links = [], highlight = "", sourcePages = [], focusPage }: Props) {
  const key = `${apiBase}:${documentId}:${revision}:${token}`;
  const [result, setResult] = useState<{ key: string; pdf?: ArrayBuffer; failed?: boolean }>();
  const [showExtracted, setShowExtracted] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setShowExtracted(false);
    if (revision > 0) return () => controller.abort();
    void fetch(`${apiBase}/documents/${documentId}/preview?purpose=reading`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) throw new Error("Presentation unavailable");
        const pdf = await response.arrayBuffer();
        if (new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-") throw new Error("Invalid presentation");
        if (!controller.signal.aborted) setResult({ key, pdf });
      }).catch(() => { if (!controller.signal.aborted) setResult({ key, failed: true }); });
    return () => controller.abort();
  }, [apiBase, documentId, key, revision, token]);

  if (revision > 0 || showExtracted || (result?.key === key && result.failed)) return <>
    {revision === 0 && <p className="document-reading-description">{showExtracted ? "Đang xem nội dung trích xuất." : "Chưa dựng được các trang từ tệp gốc. Đang hiển thị nội dung đã lưu; bố cục này có thể khác bản gốc."} {showExtracted && result?.key === key && result.pdf && <button type="button" onClick={() => setShowExtracted(false)}>Xem bản phân trang</button>}</p>}
    {fallback}
  </>;
  if (result?.key !== key || !result.pdf) return <div className="source-word-loading" role="status">Đang chuẩn bị các trang tài liệu… <button type="button" onClick={() => setShowExtracted(true)}>Xem nội dung đã lưu</button></div>;
  return <section data-search-document-content className={`source-paged-reader${embedded ? " source-paged-reader-embedded" : ""}`} aria-label={`Nội dung ${title}`}>
    <div className="source-word-toolbar"><span>Nội dung tài liệu</span><button type="button" onClick={() => setShowExtracted(true)}>Xem nội dung trích xuất</button></div>
    {links.some(safePdfReadingLink) && <nav className="pdf-reading-relations" aria-label="Liên kết đã gắn trong tài liệu">{links.filter(safePdfReadingLink).map((link, index) => <a key={`${link.href}:${index}`} href={link.href} target={link.external ? "_blank" : undefined} rel={link.external ? "noopener noreferrer" : undefined}>{link.label}</a>)}</nav>}
    <PaginatedPdfViewer key={key} data={result.pdf} title={title} links={links} highlight={highlight} sourceIds={Object.fromEntries(sourcePages.map(page => [page.pageNumber, page.elements.flatMap(element => [element.id, ...(element.source_element_ids ?? [])])]))} focusPage={focusPage} onError={() => setResult({ key, failed: true })} />
  </section>;
}
