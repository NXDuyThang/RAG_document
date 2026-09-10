"use client";

import { useEffect, useState } from "react";
import type { DocumentDto } from "@document-rag/contracts";
import { formatDocumentDate } from "./documentView";

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
interface RecentDocument extends DocumentDto { recently_opened_at: string }

export default function RecentlyOpenedDocuments({ admin = false }: { admin?: boolean }) {
  const [documents, setDocuments] = useState<RecentDocument[]>([]);

  useEffect(() => {
    const token = sessionStorage.getItem("access_token") ?? "";
    const controller = new AbortController();
    void fetch(`${apiBase}/documents/recent?limit=8`, { headers: { authorization: `Bearer ${token}` }, signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((body: { data?: RecentDocument[] }) => setDocuments(body.data ?? []))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (documents.length === 0) return null;
  return <section className="recent-documents" aria-labelledby="recent-documents-heading">
    <div className="recent-documents-heading"><h3 id="recent-documents-heading">Tài liệu mở gần đây</h3><span>{documents.length} tài liệu</span></div>
    <div className="recent-documents-strip">
      {documents.map((document) => <a key={document.id} href={`${admin ? "/admin" : ""}/documents/${document.id}`} className="recent-document-card">
        <span className={`document-file-type ${document.file_type.toLowerCase()}`}>{document.file_type}</span>
        <strong title={document.title}>{document.title}</strong>
        <small>{document.document_code ?? "Không có mã"}</small>
        <time dateTime={document.recently_opened_at}>Mở {formatDocumentDate(document.recently_opened_at)}</time>
      </a>)}
    </div>
  </section>;
}
