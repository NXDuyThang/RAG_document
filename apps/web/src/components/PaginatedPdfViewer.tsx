"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import PdfReadingOverlay from "./PdfReadingOverlay";
import type { PdfReadingLink } from "./pdfReadingLinks";
import type { PDFPageProxy } from "pdfjs-dist";
import { visiblePdfPage } from "./pdfPageNavigation";

function SourcePage({ number, width, stage, links, highlight, citation, sourceIds, onError }: { number: number; width: number; stage: React.RefObject<HTMLDivElement>; links: PdfReadingLink[]; highlight: string; citation?: string; sourceIds: string[]; onError: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [renderedWidth, setRenderedWidth] = useState<number>();
  const [visible, setVisible] = useState(number === 1);
  const [ratio, setRatio] = useState(Math.SQRT2);
  const textReady = useCallback(() => setRenderedWidth(width), [width]);
  const pageReady = useCallback((page: PDFPageProxy) => { const viewport = page.getViewport({ scale: 1 }); setRatio(viewport.height / viewport.width); }, []);
  useEffect(() => { if (!visible) setRenderedWidth(undefined); }, [visible]);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)), { root: stage.current, rootMargin: "850px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [stage]);
  return <article ref={ref} className="source-pdf-page" data-page-number={number} data-source-page={number} data-source-element-ids={sourceIds.join(" ")} aria-label={`Trang ${number}`} style={{ width }}>
    <div ref={paper} className="source-pdf-paper" style={{ minHeight: width * ratio }}>
      {visible && <Page pageNumber={number} width={width} renderAnnotationLayer={false} renderTextLayer
        loading={<span className="source-pdf-page-loading">Đang tải trang {number}…</span>}
        onRenderTextLayerSuccess={textReady}
        onLoadError={onError} onRenderError={onError}
        onLoadSuccess={pageReady} />}
      {visible && renderedWidth === width && <PdfReadingOverlay paper={paper} revision={renderedWidth} links={links} highlight={highlight} citation={citation} />}
    </div>
    <footer>Trang {number}</footer>
  </article>;
}

export default function PaginatedPdfViewer({ data, title, onError, links = [], highlight = "", citation, sourceIds = {}, focusPage }: { data: ArrayBuffer; title: string; onError: () => void; links?: PdfReadingLink[]; highlight?: string; citation?: string; sourceIds?: Record<number, string[]>; focusPage?: number }) {
  const frame = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const animationFrame = useRef<number>();
  const reportError = useRef(onError);
  useEffect(()=>{reportError.current=onError;},[onError]);
  const [worker, setWorker] = useState<InstanceType<typeof pdfjs.PDFWorker>>();
  const [width, setWidth] = useState(760), [pages, setPages] = useState(0), [page, setPage] = useState(1), [zoom, setZoom] = useState(1), [target, setTarget] = useState("1");
  // PDF.js may transfer its buffer to the worker. Preserve the caller's data
  // so toggling the extracted view never leaves a detached input buffer.
  const file = useMemo(() => ({ data: new Uint8Array(data.slice(0)) }), [data]);
  const options = useMemo(() => ({ worker }), [worker]);
  useEffect(() => {
    // A global shared worker can still be closing when the next document
    // mounts. A dedicated port prevents cross-document destroy/create races.
    let port: Worker | undefined;
    try {
      port = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
      const instance = pdfjs.PDFWorker.create({ port });
      const failed = () => reportError.current();
      port.addEventListener("error", failed);
      setWorker(instance);
      return () => { port?.removeEventListener("error",failed); instance.destroy(); port?.terminate(); };
    } catch { port?.terminate(); reportError.current(); }
  }, []);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(180, Math.min(900, element.clientWidth - (element.clientWidth < 600 ? 20 : 64)))));
    observer.observe(element);
    return () => { observer.disconnect(); if (animationFrame.current) cancelAnimationFrame(animationFrame.current); };
  }, []);
  const goTo = useCallback((value: number) => {
    if (!Number.isInteger(value) || value < 1 || value > pages) { setTarget(String(page)); return; }
    if (animationFrame.current) cancelAnimationFrame(animationFrame.current);
    const element = stage.current?.querySelector<HTMLElement>(`[data-page-number="${value}"]`);
    if (element && stage.current) stage.current.scrollTo({ top: stage.current.scrollTop + element.getBoundingClientRect().top - stage.current.getBoundingClientRect().top - 16 });
    setPage(value); setTarget(String(value));
  }, [page, pages]);
  useEffect(() => {
    if (!focusPage || focusPage < 1 || focusPage > pages) return;
    const element = stage.current?.querySelector<HTMLElement>(`[data-page-number="${focusPage}"]`);
    if (element && stage.current) stage.current.scrollTo({ top: stage.current.scrollTop + element.getBoundingClientRect().top - stage.current.getBoundingClientRect().top - 16 });
    setPage(focusPage); setTarget(String(focusPage));
  }, [focusPage, pages]);
  const trackPage = () => {
    if (animationFrame.current) cancelAnimationFrame(animationFrame.current);
    animationFrame.current = requestAnimationFrame(() => {
      const root = stage.current;
      if (!root) return;
      const number = visiblePdfPage([...root.querySelectorAll<HTMLElement>("article.source-pdf-page")].map(element=>({number:Number(element.dataset.pageNumber),bottom:element.getBoundingClientRect().bottom})),root.getBoundingClientRect().top,root.scrollTop,root.scrollHeight,root.clientHeight);
      if (number !== undefined && Number.isInteger(number) && number > 0) { setPage(number); setTarget(String(number)); }
    });
  };
  return <div ref={frame} className="source-pdf-viewer" aria-label={`Bản đọc phân trang: ${title}`}>
    <div className="source-pdf-controls">
      <button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)}>Trang trước</button>
      <form onSubmit={event => { event.preventDefault(); goTo(Number(target)); }}>
        <label>Trang <input aria-label="Số trang cần xem" type="number" min={1} max={pages || 1} required value={target} disabled={!pages} onChange={event => setTarget(event.target.value)} /></label>
        <span aria-live="polite">/ {pages || "…"}</span><button type="submit" disabled={!pages}>Đi</button>
      </form>
      <button type="button" disabled={!pages || page >= pages} onClick={() => goTo(page + 1)}>Trang sau</button>
      <div className="source-pdf-zoom"><button type="button" aria-label="Thu nhỏ trang" disabled={zoom <= .6} onClick={() => setZoom(value => Math.max(.6, Math.round((value - .1) * 10) / 10))}>−</button><span>{Math.round(zoom * 100)}%</span><button type="button" aria-label="Phóng to trang" disabled={zoom >= 2} onClick={() => setZoom(value => Math.min(2, Math.round((value + .1) * 10) / 10))}>+</button></div>
    </div>
    <div ref={stage} className="source-pdf-stage" onScroll={trackPage}>
      {worker && <Document file={file} options={options} loading={<p role="status">Đang mở các trang tài liệu…</p>} onLoadSuccess={({ numPages }) => { setPages(numPages); setPage(1); setTarget("1"); }} onLoadError={onError}>
        {Array.from({ length: pages }, (_, index) => <SourcePage key={index + 1} number={index + 1} width={Math.round(width * zoom)} stage={stage} links={links} highlight={highlight} citation={focusPage === index + 1 || (!focusPage && pages === 1) ? citation : undefined} sourceIds={sourceIds[index + 1] ?? []} onError={onError} />)}
      </Document>}
    </div>
  </div>;
}
