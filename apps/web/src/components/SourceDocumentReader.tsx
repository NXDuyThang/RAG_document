"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { safePdfReadingLink, type PdfReadingLink } from "./pdfReadingLinks";
import type { StructuredPageDto } from "@document-rag/contracts";
import { DocumentResponseError, readDocumentResource } from "./documentResource";

const PaginatedPdfViewer = dynamic(() => import("./PaginatedPdfViewer"), { ssr: false });

interface Props {
  apiBase: string; documentId: string; token: string; title: string;
  revision?: number; sourceVersion?: string; fallback: ReactNode; embedded?: boolean; hasText?: boolean;
  links?: PdfReadingLink[]; highlight?: string; citation?: string; sourcePages?: StructuredPageDto[]; focusPage?: number;
}

/** Physical source pages, independent of the text/chunks used by RAG. */
export default function SourceDocumentReader({ apiBase, documentId, token, title, revision = 0, sourceVersion = "", fallback, hasText, embedded, links = [], highlight = "", citation, sourcePages = [], focusPage }: Props) {
  const [nativeUrl, setNativeUrl] = useState("");
  const [nativeKey, setNativeKey] = useState("");
  const [selection, setSelection] = useState<{ key: string; reading: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const key = `${apiBase}:${documentId}:${revision}:${sourceVersion}:${token}:${attempt}`;
  const [result, setResult] = useState<{ key: string; pdf?: ArrayBuffer; failed?: boolean; denied?: boolean }>();
  useEffect(() => {
    const controller = new AbortController();
    void readDocumentResource(`${apiBase}/documents/${documentId}/preview?purpose=reading`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal }, async response => {
        if (!response.headers.get("content-type")?.includes("application/pdf")) throw new Error("Presentation unavailable");
        const pdf = await response.arrayBuffer();
        if (new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-") throw new Error("Invalid presentation");
        return pdf;
      }, 90_000).then(pdf => { if (!controller.signal.aborted) setResult({ key, pdf }); })
      .catch(reason => { if (!controller.signal.aborted) setResult({ key, failed: true, denied: reason instanceof DocumentResponseError && [401,403].includes(reason.status) }); });
    return () => controller.abort();
  }, [apiBase, documentId, key, token]);

  useEffect(() => {
    if (nativeKey !== key || !result?.pdf || result.key !== key) return;
    const url = URL.createObjectURL(new Blob([result.pdf], { type: "application/pdf" }));
    setNativeUrl(url);
    return () => { URL.revokeObjectURL(url); setNativeUrl(""); };
  }, [nativeKey, key, result]);
  if (nativeKey === key && nativeUrl && result?.key === key && result.pdf) return <>
    <div className="document-reading-feedback">
      <span>Đang sử dụng trình đọc PDF của trình duyệt.</span>
      <button type="button" onClick={() => setResult({ key, failed: true })}>Xem bản đọc đã lưu</button>
    </div>
    <iframe title={title} src={nativeUrl + (focusPage ? "#page=" + focusPage : "")} style={{width:"100%", height:"72dvh", border:0}} />
  </>;
  if (result?.key === key && result.denied) return <p role="alert" className="document-reading-feedback">Phiên đăng nhập hoặc quyền xem tài liệu đã thay đổi. Vui lòng tải lại trang để kiểm tra quyền truy cập.</p>;
  if (result?.key === key && result.failed) return <>
    <div className="document-reading-feedback" role="status"><p className="document-reading-description"><span aria-hidden="true">ⓘ </span>Đang hiển thị bản đọc đã lưu vì chưa tải được bản trình bày gốc.</p><button type="button" className="btn-secondary" onClick={()=>setAttempt(value=>value+1)}>Thử lại</button></div>
    {fallback}
  </>;
  if (result?.key !== key || !result.pdf) return <div className="source-word-loading" role="status">Đang chuẩn bị các trang tài liệu…</div>;
  const canReadText = hasText || sourcePages.some(page => page.elements.some(el => el.text?.trim()));
  const reading = canReadText && (selection?.key === key ? selection.reading : revision > 0);
  const destinations = Array.from(new Map(links.filter(safePdfReadingLink).map(link => [link.href, link])).values());
  return <>
    {canReadText && <div className="document-format-switch" role="group" aria-label="Cách hiển thị nội dung">
      <button type="button" aria-pressed={!reading} onClick={() => setSelection({ key, reading: false })}>Bản gốc</button>
      <button type="button" aria-pressed={reading} onClick={() => setSelection({ key, reading: true })}>Bản đọc</button>
    </div>}
    {reading ? fallback : <section data-search-document-content className={`source-paged-reader${embedded ? " source-paged-reader-embedded" : ""}`} aria-label={`Nội dung ${title}`}>
    <div className="source-word-toolbar"><span>Nội dung tài liệu</span></div>
    {destinations.length > 0 && <nav className="pdf-reading-relations" aria-label="Liên kết đã gắn trong tài liệu">{destinations.map((link, index) => <a key={`${link.href}:${index}`} href={link.href} target={link.external ? "_blank" : undefined} rel={link.external ? "noopener noreferrer" : undefined}>{link.label}</a>)}</nav>}
    <PaginatedPdfViewer key={key} data={result.pdf} title={title} links={links} highlight={highlight} citation={citation} sourceIds={Object.fromEntries(sourcePages.map(page => [page.pageNumber, page.elements.flatMap(element => [element.id, ...(element.source_element_ids ?? [])])]))} focusPage={focusPage} onError={() => setNativeKey(key)} />
    </section>}
  </>;
}
