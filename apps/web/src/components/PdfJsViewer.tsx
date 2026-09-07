"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

if (typeof window !== "undefined" && !pdfjs.GlobalWorkerOptions.workerPort) {
  pdfjs.GlobalWorkerOptions.workerPort = new Worker(
    new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
    { type: "module" },
  );
}

export default function PdfJsViewer({ data, title }: { data: ArrayBuffer; title: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => setWidth(Math.max(280, Math.min(1100, element.clientWidth - 32)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="original-viewer pdfjs-viewer" aria-label={`Bản trình bày PDF: ${title}`}>
      <div className="original-viewer-toolbar">
        <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Trang trước</button>
        <span>Trang {page}{pages ? ` / ${pages}` : ""}</span>
        <button type="button" className="btn-secondary" disabled={!pages || page >= pages} onClick={() => setPage((value) => value + 1)}>Trang sau</button>
        <button type="button" className="btn-secondary" disabled={zoom <= 0.6} onClick={() => setZoom((value) => Math.max(0.5, value - 0.1))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" className="btn-secondary" disabled={zoom >= 2} onClick={() => setZoom((value) => Math.min(2, value + 0.1))}>+</button>
      </div>
      <div className="pdfjs-page-stage">
        <Document
          file={data}
          loading={<p>Đang dựng PDF bằng PDF.js...</p>}
          error={<p className="viewer-error">Không thể dựng tệp PDF này.</p>}
          onLoadSuccess={({ numPages }) => { setPages(numPages); setPage((value) => Math.min(value, numPages)); }}
        >
          <Page pageNumber={page} width={width * zoom} renderAnnotationLayer renderTextLayer />
        </Document>
      </div>
    </div>
  );
}
