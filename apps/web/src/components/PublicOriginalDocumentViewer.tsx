"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const PdfJsViewer = dynamic(() => import("./PdfJsViewer"), { ssr: false });

export default function PublicOriginalDocumentViewer({ apiBase, shareToken, title }: { apiBase: string; shareToken: string; title: string }) {
  const [pdf, setPdf] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/original`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Không thể tải bản gốc từ liên kết chia sẻ.");
        setPdf(await response.arrayBuffer());
      })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Không thể tải bản gốc."); });
    return () => controller.abort();
  }, [apiBase, shareToken]);

  if (error) return <p className="public-document-unavailable" role="alert">{error}</p>;
  return pdf ? <PdfJsViewer data={pdf} title={title} /> : <p className="public-document-unavailable">Đang tải bản gốc…</p>;
}
