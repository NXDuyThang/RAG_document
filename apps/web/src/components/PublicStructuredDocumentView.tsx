"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { PublicDocumentResponse, StructuredElementDto } from "@document-rag/contracts";
import { StructuredDocumentTable, forceLeftAlignedStyle, sourceElementStyle, structuredBlockStyle, structuredTextHtml, usesLeftAlignedDocumentPresentation } from "./StructuredDocumentPresentation";
import StructuredDocumentSheetView from "./StructuredDocumentSheetView";

type PublicDocument = PublicDocumentResponse["data"];
type PublicRelation = PublicDocument["relations"][number];

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttribute = (value: string) => escapeHtml(value).replace(/"/g, "&quot;");

function PublicDocumentImage({ apiBase, shareToken, element }: { apiBase: string; shareToken: string; element: StructuredElementDto }) {
  const [source, setSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!element.media_ref) return;
    const controller = new AbortController();
    let objectUrl = "";
    void fetch(`${apiBase}/public/documents/${encodeURIComponent(shareToken)}/media/${encodeURIComponent(element.media_ref)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(); objectUrl = URL.createObjectURL(await response.blob()); setSource(objectUrl); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [apiBase, element.media_ref, shareToken]);
  return <figure className="public-structured-image">{source
    ? <>{/* Blob URL đã qua share permission không thể dùng Next image optimizer. */}<img // eslint-disable-line @next/next/no-img-element
        src={source} alt={element.caption || "Ảnh trong tài liệu"} /></>
    : <div role={failed ? "alert" : "status"}>{failed ? "Không thể tải ảnh trong tài liệu." : "Đang tải ảnh…"}</div>}
    {element.caption && <figcaption>{element.caption}</figcaption>}</figure>;
}

function linkedHtml(value: string, relations: PublicRelation[]) {
  let html = escapeHtml(value);
  for (const relation of relations) {
    if (relation.requires_login || !relation.match_text) continue;
    const href = relation.target_url ?? (relation.short_code ? `/s/${relation.short_code}${relation.target_element_id ? `?focus=${encodeURIComponent(relation.target_element_id)}` : ""}` : "");
    if (!href) continue;
    const match = escapeHtml(relation.match_text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${match.replace(/\s+/g, "\\s*")})`, "gi");
    const external = relation.target_url ? ' target="_blank" rel="noopener noreferrer"' : "";
    html = html.replace(regex, `<a class="public-inline-document-link" href="${escapeAttribute(href)}" title="${escapeAttribute(relation.title)}"${external}>$1<span class="public-inline-document-tooltip">${escapeHtml(relation.title)}</span></a>`);
  }
  return html;
}

export default function PublicStructuredDocumentView({ apiBase, shareToken, document }: { apiBase: string; shareToken: string; document: PublicDocument }) {
  const forceLeftAlign = usesLeftAlignedDocumentPresentation(document.file_type);
  useEffect(() => {
    const focus = new URLSearchParams(window.location.search).get("focus");
    if (!focus) return;
    const target = Array.from(window.document.querySelectorAll<HTMLElement>("[data-source-element-ids]")).find((element) => element.dataset.sourceElementIds?.split(" ").includes(focus));
    if (!target) return;
    target.classList.add("document-link-focus");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    const timeout = window.setTimeout(() => target.classList.remove("document-link-focus"), 4_000);
    return () => window.clearTimeout(timeout);
  }, [document.structured]);
  if (!document.structured?.pages?.length) return <div className="public-structured-document public-structured-fallback">{document.content}</div>;

  const renderPages = (pages: typeof document.structured.pages) => {
    const elements = pages.flatMap((page) => page.elements.map((element) => ({ ...element, __pageNumber: page.pageNumber, __sourceElementIds: [element.id] })));
    return elements.map((element) => {
    if (element.type === "table" && element.rows) return <StructuredDocumentTable key={element.id} element={element as typeof element & { rows: string[][] }} forceLeftAlign={forceLeftAlign} htmlForText={(text) => linkedHtml(text, document.relations)} />;
    if (element.type === "image" && element.media_ref) return <div key={element.id} data-source-element-ids={element.id}><PublicDocumentImage apiBase={apiBase} shareToken={shareToken} element={element} /></div>;
    const text = String(element.text ?? "").trim();
    if (!text) return null;
    const style: CSSProperties = forceLeftAlignedStyle({ ...structuredBlockStyle(element.type, text, element.heading_level), ...sourceElementStyle(element.style), whiteSpace: "pre-wrap" }, forceLeftAlign);
    return <div key={element.id} id={`element-${element.id}`} data-source-element-ids={element.id} style={style} dangerouslySetInnerHTML={{ __html: structuredTextHtml(element, (runText) => linkedHtml(runText, document.relations)) }} />;
    });
  };
  return <div className="public-structured-document"><StructuredDocumentSheetView pages={document.structured.pages} containerStyle={{ minHeight: "50vh" }} renderPages={renderPages} /></div>;
}
