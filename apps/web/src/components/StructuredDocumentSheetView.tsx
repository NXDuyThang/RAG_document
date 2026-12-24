"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { StructuredPageDto } from "@document-rag/contracts";
import { getStructuredSpreadsheetSheets, selectStructuredPages } from "./structuredDocumentSheets";
import { isSpreadsheetDocumentType } from "./documentPresentation";
import { isLamHaiReadingDocument } from "./documentReadingLayout";

interface StructuredDocumentSheetViewProps {
  fileType?: string;
  documentCode?: string | null;
  reflow?: boolean;
  pages: StructuredPageDto[];
  activeElementIds?: string[];
  focusPage?: number;
  containerStyle: CSSProperties;
  renderPages: (pages: StructuredPageDto[], lamHaiReading: boolean) => ReactNode;
}

export default function StructuredDocumentSheetView({ pages, activeElementIds = [], focusPage, containerStyle, renderPages, reflow = false, fileType, documentCode }: StructuredDocumentSheetViewProps) {
  const sheets = useMemo(() => getStructuredSpreadsheetSheets(pages), [pages]);
  const [selectedPageNumber, setSelectedPageNumber] = useState<number | null>(sheets[0]?.pageNumber ?? null);
  const visiblePages = selectStructuredPages(pages, selectedPageNumber);
  const visiblePageNumber = visiblePages[0]?.pageNumber ?? null;
  const continuous = reflow && !isSpreadsheetDocumentType(fileType) && sheets.length === 0;
  const lamHaiReading = reflow && isLamHaiReadingDocument(documentCode);
  const readingClass = `document-reading-view${continuous ? " document-continuous-view" : ""}${lamHaiReading ? " document-reading-lamhai" : ""}`;

  useEffect(() => {
    if (sheets.length > 0 && !sheets.some((sheet) => sheet.pageNumber === selectedPageNumber)) {
      setSelectedPageNumber(sheets[0]!.pageNumber);
    }
  }, [selectedPageNumber, sheets]);

  useEffect(() => {
    const matchingSheet = activeElementIds.length > 0
      ? sheets.find(({ page }) => page.elements.some((element) => activeElementIds.includes(element.id)))
      : undefined;
    if (matchingSheet) setSelectedPageNumber(matchingSheet.pageNumber);
    else if (focusPage && sheets.some(sheet => sheet.pageNumber === focusPage)) setSelectedPageNumber(focusPage);
  }, [activeElementIds, focusPage, sheets]);

  return <div data-search-document-content className={reflow ? readingClass : undefined} style={containerStyle}>
    {reflow && !lamHaiReading && <><div className="document-reading-toolbar"><div><span className="document-reading-eyebrow">Nội dung đã xử lý</span><strong>{continuous ? "Nội dung tài liệu" : "Bản đọc có cấu trúc"}</strong></div><span>{pages.length} {sheets.length ? "sheet" : "trang nguồn"}</span></div>
    <p className="document-reading-description">{continuous ? "Căn lề và giãn dòng để dễ đọc, giữ thứ tự đoạn văn, tiêu đề, danh sách và bảng của tài liệu." : "Tự dàn lại bố cục để dễ đọc, giữ nguyên nội dung và thứ tự từ tài liệu."}</p></>}
    {sheets.length > 1 && <div role="tablist" aria-label="Các sheet trong tài liệu" className="structured-sheet-tabs">
      {sheets.map((sheet) => {
        const selected = sheet.pageNumber === visiblePageNumber;
        return <button
          key={sheet.pageNumber}
          type="button"
          role="tab"
          aria-selected={selected}
          className={selected ? "structured-sheet-tab active" : "structured-sheet-tab"}
          onClick={() => setSelectedPageNumber(sheet.pageNumber)}
        >{sheet.name}</button>;
      })}
    </div>}
    {!reflow ? renderPages(visiblePages, false) : <div className={`document-reading-body${continuous ? " document-continuous-content" : ""}`}>
      {renderPages(visiblePages, lamHaiReading)}
    </div>}
  </div>;
}
