"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { StructuredPageDto } from "@document-rag/contracts";
import { getStructuredSpreadsheetSheets, selectStructuredPages } from "./structuredDocumentSheets";
import { buildDocumentReadingSections } from "./documentReadingLayout";

interface StructuredDocumentSheetViewProps {
  reflow?: boolean;
  expandAll?: boolean;
  pages: StructuredPageDto[];
  activeElementIds?: string[];
  containerStyle: CSSProperties;
  renderPages: (pages: StructuredPageDto[]) => ReactNode;
}

export default function StructuredDocumentSheetView({ pages, activeElementIds = [], containerStyle, renderPages, reflow = false, expandAll = false }: StructuredDocumentSheetViewProps) {
  const sheets = useMemo(() => getStructuredSpreadsheetSheets(pages), [pages]);
  const [selectedPageNumber, setSelectedPageNumber] = useState<number | null>(sheets[0]?.pageNumber ?? null);
  const visiblePages = selectStructuredPages(pages, selectedPageNumber);
  const visiblePageNumber = visiblePages[0]?.pageNumber ?? null;
  const sections = useMemo(() => reflow ? buildDocumentReadingSections(pages) : [], [pages, reflow]);
  const [visibleSections, setVisibleSections] = useState(8);
  const activeSection = sections.findIndex((section) => section.elementIds.some((id) => activeElementIds.includes(id)));
  const sectionCount = expandAll ? sections.length : Math.max(visibleSections, activeSection + 1);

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

  return <div data-search-document-content className={reflow ? "document-reading-view" : undefined} style={containerStyle}>
    {reflow && <><div className="document-reading-toolbar"><div><span className="document-reading-eyebrow">Nội dung đã xử lý</span><strong>Bản đọc có cấu trúc</strong></div><span>{pages.length} {sheets.length ? "sheet" : "trang nguồn"}{!sheets.length && sections.length > 1 ? ` · ${sections.length} mục` : ""}</span></div>
    <p className="document-reading-description">Tự dàn lại bố cục để dễ đọc, giữ nguyên nội dung và thứ tự từ tài liệu.</p></>}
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
    {!reflow ? renderPages(visiblePages) : sheets.length ? <div className="document-reading-body">{renderPages(visiblePages)}</div> : <>
      {sections.length > 1 && <details className="document-reading-outline"><summary>Các mục trong nội dung ({sections.length})</summary><ol>{sections.map((section) => <li key={section.id}>{section.title}</li>)}</ol></details>}
      <div className="document-reading-body">{sections.slice(0, sectionCount).map((section, index) => <section className="document-reading-section" key={section.id}>
        <div className="document-reading-section-meta"><span>Mục {String(index + 1).padStart(2, "0")}</span><span>Trang nguồn {section.pages[0]?.pageNumber}{section.pages.length > 1 ? `–${section.pages[section.pages.length - 1]?.pageNumber}` : ""}</span></div>
        {renderPages(section.pages)}
      </section>)}</div>
      {sectionCount < sections.length && <button type="button" className="document-reading-more" onClick={() => setVisibleSections(sectionCount + 8)}>Xem thêm nội dung · {sections.length - sectionCount} mục còn lại</button>}
    </>}
  </div>;
}
