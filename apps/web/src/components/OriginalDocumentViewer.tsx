"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const PdfJsViewer = dynamic(() => import("./PdfJsViewer"), { ssr: false });

export default function OriginalDocumentViewer({ apiBase, documentId, fileType, title, token }: { apiBase: string; documentId: string; fileType: string; title: string; token: string }) {
  const [pdf, setPdf] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setPdf(null);
    void fetch(`${apiBase}/documents/${documentId}/preview`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error?.message ?? "Không thể tải bản trình bày");
        }
        setPdf(await response.arrayBuffer());
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Không thể tải bản trình bày");
      });
    return () => controller.abort();
  }, [apiBase, documentId, token]);

  if (error) return <div className="viewer-error" role="alert">{error} Bạn vẫn có thể tải file gốc hoặc xem nội dung trích xuất.</div>;
  return <>
    {fileType !== "PDF" && <p className="document-reading-description">Bản xem từ tệp {fileType}. Bạn có thể tải bản gốc để mở và chỉnh sửa đầy đủ trong ứng dụng Office.</p>}
    {pdf ? <PdfJsViewer data={pdf} title={title} /> : <p role="status">Đang chuẩn bị bản xem tài liệu…</p>}
  </>;
}
