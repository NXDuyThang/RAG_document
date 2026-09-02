"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { StructuredPageDto } from "@document-rag/contracts";
import { getStructuredSpreadsheetSheets, selectStructuredPages } from "./structuredDocumentSheets";

interface StructuredDocumentSheetViewProps {
  pages: StructuredPageDto[];
  activeElementIds?: string[];
  containerStyle: CSSProperties;
  renderPages: (pages: StructuredPageDto[]) => ReactNode;
}

export default function StructuredDocumentSheetView({ pages, activeElementIds = [], containerStyle, renderPages }: StructuredDocumentSheetViewProps) {
  const sheets = useMemo(() => getStructuredSpreadsheetSheets(pages), [pages]);
  const [selectedPageNumber, setSelectedPageNumber] = useState<number | null>(sheets[0]?.pageNumber ?? null);
  const visiblePages = selectStructuredPages(pages, selectedPageNumber);
  const visiblePageNumber = visiblePages[0]?.pageNumber ?? null;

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
  }, [activeElementIds, sheets]);

  return <div data-search-document-content style={containerStyle}>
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
    {renderPages(visiblePages)}
  </div>;
}
