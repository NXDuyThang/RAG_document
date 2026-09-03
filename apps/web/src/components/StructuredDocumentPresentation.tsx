"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { StructuredElementDto, StructuredElementStyleDto } from "@document-rag/contracts";
import { normalizedPresentationRows } from "./structuredTablePresentation";
import { forceLeftAlignedStyle } from "./documentPresentation";
export { normalizedPresentationRows } from "./structuredTablePresentation";
export { forceLeftAlignedStyle, usesLeftAlignedDocumentPresentation } from "./documentPresentation";

interface TableProps {
  element: {
    id: string;
    rows: string[][];
    cells?: Array<Array<{ text: string; row: number; column: number; rowspan?: number; colspan?: number; is_header?: boolean }>>;
    headers?: Array<{ column: number; text: string }>;
    normalized_rows?: Array<{
      id: string;
      type: "group_header" | "data";
      page: number;
      cells: Array<{ column: number; text: string; rowspan: number; colspan: number; style?: StructuredElementStyleDto }>;
    }>;
    __pageNumber: number;
    __sourceElementIds: string[];
  };
  htmlForText: (text: string) => string;
  forceLeftAlign?: boolean;
}

export type StructuredTableRole = "layout-header" | "layout-footer" | "key-value" | "data";

const officialHeader = /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM|Độc lập\s*-\s*Tự do|CHÍNH PHỦ/iu;
const signatureBlock = /Nơi nhận|KT\.|TM\.|TL\.|CHỦ TỊCH|GIÁM ĐỐC|BỘ TRƯỞNG/iu;
const divider = /^[_–—-]{5,}$/u;
const dateLine = /^(?:[A-ZĐÀ-Ỹ][\p{L}\s]+,\s*)?ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}/iu;

function isShortLabel(value: string) {
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= 40 && /[:：]$/u.test(normalized);
}

/** Classifies by table geometry and label/value shape, not by one document template. */
export function classifyStructuredTable(rows: string[][]): StructuredTableRole {
  const columnCount = Math.max(0, ...rows.map((row) => row.length));
  const text = rows.flat().join("\n");
  if (columnCount === 2 && signatureBlock.test(text)) return "layout-footer";

  if (rows.length === 1 && columnCount === 2) {
    const populated = rows[0]!.filter((cell) => cell.trim());
    const multiline = populated.filter((cell) => cell.split("\n").filter(Boolean).length >= 2).length;
    const uppercaseLines = populated.flatMap((cell) => cell.split("\n"))
      .filter((line) => /\p{L}/u.test(line) && line === line.toUpperCase()).length;
    if (officialHeader.test(text) || (populated.length === 2 && multiline === 2 && uppercaseLines >= 2)) return "layout-header";
  }

  if (columnCount >= 2 && columnCount % 2 === 0 && rows.length <= 20) {
    let labels = 0;
    let candidates = 0;
    for (const row of rows) {
      for (let column = 0; column < columnCount; column += 2) {
        const label = row[column] ?? "";
        const value = row[column + 1] ?? "";
        if (!label.trim() && !value.trim()) continue;
        candidates += 1;
        if (isShortLabel(label)) labels += 1;
      }
    }
    if (candidates > 0 && labels / candidates >= 0.6) return "key-value";
  }

  return "data";
}

export function sourceFontSizeStyle(fontSize: unknown): CSSProperties {
  if (typeof fontSize !== "number" || !Number.isFinite(fontSize)) return {};
  // Several PDF producers expose glyph-transform height, not a usable CSS size.
  if (fontSize < 7 || fontSize > 36) return {};
  return { fontSize: `${fontSize}pt` };
}

export function sourceElementStyle(style: StructuredElementStyleDto | undefined): CSSProperties {
  if (!style) return {};
  return {
    ...sourceFontSizeStyle(style.fontSize),
    ...(style.bold !== undefined ? { fontWeight: style.bold ? "bold" : "normal" } : {}),
    ...(style.italic !== undefined ? { fontStyle: style.italic ? "italic" : "normal" } : {}),
    ...(style.underline !== undefined ? { textDecoration: style.underline ? "underline" : "none" } : {}),
    ...(style.alignment ? { textAlign: style.alignment, ...(style.alignment !== "justify" ? { textIndent: 0 } : {}) } : {}),
    ...(typeof style.lineSpacing === "number" && style.lineSpacing >= 0.5 && style.lineSpacing <= 5 ? { lineHeight: style.lineSpacing } : {}),
    ...(typeof style.spaceBefore === "number" && style.spaceBefore >= 0 && style.spaceBefore <= 144 ? { marginTop: `${style.spaceBefore}pt` } : {}),
    ...(typeof style.spaceAfter === "number" && style.spaceAfter >= 0 && style.spaceAfter <= 144 ? { marginBottom: `${style.spaceAfter}pt` } : {}),
    ...(typeof style.indentLeft === "number" && style.indentLeft >= -144 && style.indentLeft <= 720 ? { marginLeft: `${style.indentLeft}pt` } : {}),
    ...(typeof style.indentRight === "number" && style.indentRight >= -144 && style.indentRight <= 720 ? { marginRight: `${style.indentRight}pt` } : {}),
    ...(typeof style.firstLineIndent === "number" && style.firstLineIndent >= -144 && style.firstLineIndent <= 144 ? { textIndent: `${style.firstLineIndent}pt` } : {}),
  };
}

export function structuredTextHtml(element: Pick<StructuredElementDto, "text" | "runs">, htmlForText: (text: string) => string): string {
  if (!element.runs?.length || element.runs.map((run) => run.text).join("") !== (element.text ?? "")) return htmlForText(element.text ?? "");
  return element.runs.map((run) => {
    const declarations = [run.bold !== undefined ? `font-weight:${run.bold ? "bold" : "normal"}` : "", run.italic !== undefined ? `font-style:${run.italic ? "italic" : "normal"}` : "", run.underline !== undefined ? `text-decoration:${run.underline ? "underline" : "none"}` : ""].filter(Boolean).join(";");
    return declarations ? `<span style="${declarations}">${htmlForText(run.text)}</span>` : htmlForText(run.text);
  }).join("");
}

export function AuthenticatedDocumentImage({ apiBase, documentId, element, token, forceLeftAlign = false }: { apiBase: string; documentId: string; element: StructuredElementDto; token: string; forceLeftAlign?: boolean }) {
  const [source, setSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!element.media_ref || !token) return;
    let active = true;
    let objectUrl: string | undefined;
    setFailed(false);
    setSource(undefined);
    void fetch(`${apiBase}/documents/${documentId}/media/${encodeURIComponent(element.media_ref)}`, { headers: { authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error("Image unavailable");
        objectUrl = URL.createObjectURL(await response.blob());
        if (active) setSource(objectUrl); else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [apiBase, documentId, element.media_ref, token]);

  return <figure style={{ margin: forceLeftAlign ? "16px 0" : "16px auto", maxWidth: "100%", textAlign: forceLeftAlign ? "left" : "center" }}>
    {source ? <>
      {/* Authenticated blob URLs cannot use the Next image optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={source} alt={element.caption || "Ảnh trong tài liệu"} style={{ display: "block", maxWidth: "100%", height: "auto", margin: forceLeftAlign ? 0 : "0 auto" }} />
    </>
      : <div role={failed ? "alert" : "status"} style={{ padding: "24px", color: "#64748b", background: "#f8fafc" }}>{failed ? "Không thể tải ảnh trong tài liệu." : "Đang tải ảnh…"}</div>}
    {(element.caption || element.text) && <figcaption style={{ marginTop: "8px", color: "#475569", whiteSpace: "pre-wrap", textAlign: "left" }}>
      {element.caption && <strong style={{ display: "block", textAlign: forceLeftAlign ? "left" : "center", marginBottom: element.text ? "6px" : 0 }}>{element.caption}</strong>}
      {element.text && <span>{element.text}</span>}
    </figcaption>}
  </figure>;
}

function officialLineStyle(line: string): CSSProperties {
  if (divider.test(line)) return { height: "8px", margin: "2px auto 7px", width: "42%", borderTop: "1.5px solid #111827" };
  if (dateLine.test(line)) return { marginTop: "8px", textAlign: "right", fontStyle: "italic", fontWeight: 400 };
  if (/^Số\s*:/iu.test(line)) return { marginTop: "7px", fontWeight: 400 };
  if (/^Độc lập\s*-\s*Tự do\s*-\s*Hạnh phúc$/iu.test(line)) return { fontWeight: 700 };
  if (line === line.toUpperCase() && /\p{L}/u.test(line)) return { fontWeight: 700, letterSpacing: "0.01em" };
  return {};
}

function OfficialCell({ value, htmlForText, forceLeftAlign = false }: { value: string; htmlForText: (text: string) => string; forceLeftAlign?: boolean }) {
  return <>
    {value.split("\n").map((sourceLine, index) => {
      const line = sourceLine.trim();
      if (!line) return null;
      if (divider.test(line)) return <div key={index} aria-hidden="true" style={forceLeftAlign ? { ...officialLineStyle(line), marginLeft: 0, marginRight: 0 } : officialLineStyle(line)} />;
      return <div key={index} style={forceLeftAlignedStyle(officialLineStyle(line), forceLeftAlign)} dangerouslySetInnerHTML={{ __html: htmlForText(line) }} />;
    })}
  </>;
}

export function StructuredDocumentTable({ element, htmlForText, forceLeftAlign = false }: TableProps) {
  const presentationRows = normalizedPresentationRows(element);
  const role = classifyStructuredTable(presentationRows.map((row) => row.cells.map((cell) => cell.text)));
  const isOfficialHeader = role === "layout-header";
  const isSignature = role === "layout-footer";
  const isKeyValue = role === "key-value";
  const borderless = isOfficialHeader || isSignature || isKeyValue;

  return <div data-table-role={role} data-source-page={element.__pageNumber} data-source-element-ids={element.__sourceElementIds.join(" ")} style={{ margin: isOfficialHeader ? "0 0 30px" : isKeyValue ? "10px 0 12px" : "0 0 16px", overflowX: "auto" }}>
    <table className={isOfficialHeader ? "structured-official-table" : isKeyValue ? "structured-key-value-table" : "structured-data-table"} style={{ width: "100%", borderCollapse: "collapse", tableLayout: isOfficialHeader || isKeyValue ? "fixed" : "auto" }}>
      <tbody>
        {presentationRows.map((row) => <tr key={row.id} data-source-page={row.page} className={row.type === "group_header" ? "structured-table-group-row" : undefined}>
          {row.cells.map((cell, columnIndex) => {
            const headerCell = !borderless && row.type === "header";
            const groupCell = row.type === "group_header";
            const labelCell = isKeyValue && columnIndex % 2 === 0;
            const style: CSSProperties = {
              width: isOfficialHeader ? (columnIndex === 0 ? "38%" : "62%") : undefined,
              border: borderless ? "none" : "1px solid #cbd5e1",
              padding: isOfficialHeader ? (columnIndex === 0 ? "4px 28px 4px 0" : "4px 0 4px 28px") : isSignature ? "8px 4px" : isKeyValue ? (labelCell ? "3px 8px 3px 0" : "3px 20px 3px 0") : "7px 9px",
              verticalAlign: isKeyValue ? "baseline" : "top",
              whiteSpace: "pre-wrap",
              lineHeight: isOfficialHeader ? 1.35 : 1.5,
              textAlign: isOfficialHeader ? "center" : undefined,
              fontWeight: headerCell || labelCell || groupCell ? 700 : undefined,
              background: headerCell ? "#f1f5f9" : groupCell ? "#f8fafc" : undefined,
              position: headerCell ? "sticky" : undefined,
              top: headerCell ? 0 : undefined,
              zIndex: headerCell ? 1 : undefined,
              ...sourceElementStyle(cell.style),
              ...(forceLeftAlign ? { textAlign: "left" } : {}),
            };
            return <td key={`${cell.column}-${columnIndex}`} rowSpan={cell.rowspan} colSpan={cell.colspan} style={style}>
              {isOfficialHeader
                ? <OfficialCell value={cell.text} htmlForText={htmlForText} forceLeftAlign={forceLeftAlign} />
                : <span dangerouslySetInnerHTML={{ __html: htmlForText(cell.text) }} />}
            </td>;
          })}
        </tr>)}
      </tbody>
    </table>
  </div>;
}

export function structuredBlockStyle(type: string, text: string): CSSProperties {
  const numberedHeading = /^([IVXLCDM]+[-.)]|\d+(?:\.\d+)*[-.)])\s*/iu.test(text);
  const letterHeading = /^[a-zđ][.)]\s*/iu.test(text);
  const uppercase = text === text.toUpperCase() && text.length > 3 && /\p{L}/u.test(text);
  const bullet = /^([-+*]|->|=>)\s*/u.test(text);
  const legalBasis = /^(?:Căn cứ|Theo đề nghị)/iu.test(text);

  if (type === "heading" && uppercase) return { margin: "20px 0 10px", textAlign: "center", fontWeight: 700, fontSize: "1.18em", lineHeight: 1.35 };
  if (type === "heading" || numberedHeading) return { margin: "14px 0 7px", textAlign: "left", fontWeight: 700, lineHeight: 1.5 };
  if (letterHeading) return { margin: "8px 0", textAlign: "justify", fontWeight: 700, fontStyle: "italic", lineHeight: 1.65 };
  if (uppercase) return { margin: "18px 0 9px", textAlign: "center", fontWeight: 700, lineHeight: 1.4 };
  if (bullet) return { margin: "7px 0", paddingLeft: "24px", textIndent: "-16px", textAlign: "justify", lineHeight: 1.65 };
  if (legalBasis) return { margin: "7px 0", textIndent: "32px", textAlign: "justify", fontStyle: "italic", lineHeight: 1.65 };
  return { margin: "7px 0", textIndent: "32px", textAlign: "justify", lineHeight: 1.65 };
}
