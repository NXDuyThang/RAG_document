"use client";

import { readDocumentResource } from "./documentResource";
import { useEffect, useState, type CSSProperties } from "react";
import type { StructuredElementDto, StructuredElementStyleDto } from "@document-rag/contracts";
import { normalizedPresentationRows } from "./structuredTablePresentation";
import { documentImageText, forceLeftAlignedStyle } from "./documentPresentation";
import { classifyExtractedTable, extractedBlockStyle, extractedSourceStyle, type ExtractedTableRole } from "./extractedContentPresentation";
export { hasAdjacentPreviousTable, normalizedPresentationRows } from "./structuredTablePresentation";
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
  readingLayout?: boolean;
}

export type StructuredTableRole = ExtractedTableRole;

/** Classifies semantic tables without relying on organization-specific text. */
export function classifyStructuredTable(rows: string[][]): StructuredTableRole {
  return classifyExtractedTable(rows);
}

export function sourceFontSizeStyle(fontSize: unknown): CSSProperties {
  if (typeof fontSize !== "number" || !Number.isFinite(fontSize)) return {};
  // Several PDF producers expose glyph-transform height, not a usable CSS size.
  if (fontSize < 7 || fontSize > 36) return {};
  return { fontSize: `${fontSize}pt` };
}

/** Keeps safe emphasis only; source geometry is too inconsistent for the AI/Search reader. */
export function sourceElementStyle(style: StructuredElementStyleDto | undefined): CSSProperties {
  return extractedSourceStyle(style);
}

export function structuredTextHtml(element: Pick<StructuredElementDto, "text" | "runs">, htmlForText: (text: string) => string): string {
  if (!element.runs?.length || element.runs.map((run) => run.text).join("") !== (element.text ?? "")) return htmlForText(element.text ?? "");
  return element.runs.map((run) => {
    const declarations = [run.bold !== undefined ? `font-weight:${run.bold ? "bold" : "normal"}` : "", run.italic !== undefined ? `font-style:${run.italic ? "italic" : "normal"}` : "", run.underline !== undefined ? `text-decoration:${run.underline ? "underline" : "none"}` : ""].filter(Boolean).join(";");
    return declarations ? `<span style="${declarations}">${htmlForText(run.text)}</span>` : htmlForText(run.text);
  }).join("");
}

export function AuthenticatedDocumentImage({ apiBase, documentId, element, token, forceLeftAlign = false }: { apiBase: string; documentId: string; element: StructuredElementDto; token: string; forceLeftAlign?: boolean }) {
  const crop = (element as StructuredElementDto & { __crop?: {width:number; height:number; top:number; heightBand:number} }).__crop;

  const [attempt,setAttempt]=useState(0);
  const key=[apiBase,documentId,element.media_ref,token,attempt].join(':');
  const [result,setResult]=useState<{key:string;source?:string;failed?:boolean}>();
  const source=result?.key===key?result.source:undefined;
  const failed=result?.key===key&&result.failed;
  const imageText = crop && source ? "" : documentImageText(element);
  useEffect(() => {
    const controller=new AbortController();let objectUrl:string|undefined;
    if (!element.media_ref || !token) {setResult({key,failed:true});return()=>controller.abort();}
    void readDocumentResource(apiBase+'/documents/'+documentId+'/media/'+encodeURIComponent(element.media_ref),{headers:{authorization:'Bearer '+token},signal:controller.signal},async response=>{
      const blob=await response.blob();if(!blob.type.startsWith('image/'))throw Error('Invalid image');return blob;
    }).then(blob=>{if(!controller.signal.aborted){objectUrl=URL.createObjectURL(blob);setResult({key,source:objectUrl});}})
      .catch(()=>{if(!controller.signal.aborted)setResult({key,failed:true});});
    return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[apiBase,documentId,element.media_ref,key,token]);

  return <figure style={{ margin: forceLeftAlign ? "16px 0" : "16px auto", maxWidth: "100%", textAlign: forceLeftAlign ? "left" : "center" }}>
    {source && crop ? <div role="region" aria-label="Sơ đồ trong tài liệu" tabIndex={0} style={{overflowX:"auto",maxWidth:"100%"}}>
      <svg role="img" aria-label={element.text} viewBox={`0 ${crop.top} ${crop.width} ${crop.heightBand}`} style={{display:"block",width:"100%",minWidth:640,overflow:"hidden"}}>
        <image href={source} width={crop.width} height={crop.height} preserveAspectRatio="none" />
      </svg>
    </div> : source ? <>
      {/* Authenticated blob URLs cannot use the Next image optimizer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={source} onError={()=>setResult({key,failed:true})} alt={element.caption || "Ảnh trong tài liệu"} style={{ display: "block", maxWidth: "100%", height: "auto", margin: forceLeftAlign ? 0 : "0 auto" }} />
    </>
      : <div role={failed ? "alert" : "status"} style={{ padding: "24px", color: "#64748b", background: "#f8fafc" }}>{failed ? <>Không thể tải ảnh trong tài liệu. <button type="button" className="btn-secondary" onClick={()=>setAttempt(value=>value+1)}>Thử tải lại ảnh</button></> : "Đang tải ảnh…"}</div>}
    {(element.caption || imageText) && <figcaption style={{ marginTop: "8px", color: "#475569", whiteSpace: "pre-wrap", textAlign: "left" }}>
      {element.caption && <strong style={{ display: "block", textAlign: forceLeftAlign ? "left" : "center", marginBottom: imageText ? "6px" : 0 }}>{element.caption}</strong>}
      {imageText && <span>{imageText}</span>}
    </figcaption>}
  </figure>;
}

export function StructuredDocumentTable({ element, htmlForText, readingLayout = false }: TableProps) {
  const presentationRows = normalizedPresentationRows(element);
  const role = classifyStructuredTable(presentationRows.map((row) => row.cells.map((cell) => cell.text)));
  const isKeyValue = role === "key-value";
  const layout = readingLayout && element.rows.length === 1 && element.rows[0]?.length === 2 && element.rows[0].every(text => text.split(/\r?\n/u).filter(line => line.trim()).length >= 3);

  return <div className="document-reading-table" role="region" tabIndex={0} aria-label="Bảng nội dung, có thể cuộn ngang" data-table-role={layout ? "layout" : role} data-source-page={element.__pageNumber} data-source-element-ids={element.__sourceElementIds.join(" ")} style={{ margin: "18px 0", maxWidth: "100%", minWidth: 0, overflowX: "auto", ...(layout ? { border: 0, borderRadius: 0 } : {}) }}>
    <table className={isKeyValue ? "structured-key-value-table" : "structured-data-table"} style={{ width: "100%", borderCollapse: "collapse", tableLayout: "auto" }}>
      <tbody>
        {presentationRows.map((row) => <tr key={row.id} data-source-page={row.page} className={row.type === "group_header" ? "structured-table-group-row" : undefined}>
          {row.cells.map((cell, columnIndex) => {
            const headerCell = row.type === "header";
            const groupCell = row.type === "group_header";
            const labelCell = isKeyValue && columnIndex % 2 === 0;
            const style: CSSProperties = {
              border: isKeyValue ? "none" : "1px solid #cbd5e1",
              padding: isKeyValue ? (labelCell ? "6px 12px 6px 0" : "6px 20px 6px 0") : "9px 11px",
              verticalAlign: isKeyValue ? "baseline" : "top",
              whiteSpace: "pre-wrap",
              lineHeight: 1.5,
              textAlign: !headerCell && /^[-+]?[\d.,]+%?$/u.test(cell.text.trim()) ? "right" : "left",
              fontWeight: headerCell || labelCell || groupCell ? 700 : undefined,
              background: headerCell ? "#f1f5f9" : groupCell ? "#f8fafc" : undefined,
              position: headerCell ? "sticky" : undefined,
              top: headerCell ? 0 : undefined,
              zIndex: headerCell ? 1 : undefined,
              ...sourceElementStyle(cell.style),
              ...(layout ? { border: 0, width: "50%", background: "transparent", position: "static" as const, textAlign: /^\s*[-•]/mu.test(cell.text) ? "left" as const : "center" as const, textAlignLast: "auto" as const, fontWeight: 400 } : {}),
            };
            const Cell = headerCell ? "th" : "td";
            return <Cell key={`${cell.column}-${columnIndex}`} scope={headerCell ? "col" : undefined} rowSpan={cell.rowspan} colSpan={cell.colspan} style={style}>
              <span dangerouslySetInnerHTML={{ __html: htmlForText(cell.text) }} />
            </Cell>;
          })}
        </tr>)}
      </tbody>
    </table>
  </div>;
}

export function structuredBlockStyle(type: string, _text: string, headingLevel?: number): CSSProperties {
  return extractedBlockStyle(type, headingLevel);
}
