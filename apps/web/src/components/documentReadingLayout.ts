import type { StructuredPageDto } from "@document-rag/contracts";

export interface ReadingSection { id: string; title: string; pages: StructuredPageDto[]; elementIds: string[] }

export function buildReadingElements(pages: StructuredPageDto[]) {
  return pages.flatMap((page) => page.elements.map((element) => ({
    ...element, __pageNumber: page.pageNumber,
    __sourceElementIds: [...new Set([element.id, ...(element.source_element_ids ?? [])])],
  })));
}

/** A derived view only: keeps text, element IDs, order and source pages unchanged. */
export function buildDocumentReadingSections(pages: StructuredPageDto[]): ReadingSection[] {
  const hasHeadings = pages.some((page) => page.elements.some((element) => element.type === "heading"));
  const hasMajorHeadings = pages.some((page) => page.elements.some((element) => element.type === "heading" && (element.heading_level ?? 1) <= 2));
  const sections: ReadingSection[] = [];
  let current: ReadingSection | undefined;
  for (const page of pages) {
    if (!hasHeadings) current = undefined;
    for (const element of page.elements) {
      const startsSection = element.type === "heading" && (!hasMajorHeadings || (element.heading_level ?? 1) <= 2);
      if (!current || startsSection) {
        current = { id: `${page.pageNumber}:${element.id}`, title: startsSection && element.text?.trim() ? element.text.trim() : hasHeadings ? "Nội dung mở đầu" : `Trang nguồn ${page.pageNumber}`, pages: [], elementIds: [] };
        sections.push(current);
      }
      let targetPage = current.pages[current.pages.length - 1];
      if (!targetPage || targetPage.pageNumber !== page.pageNumber) {
        targetPage = { ...page, elements: [] };
        current.pages.push(targetPage);
      }
      targetPage.elements.push(element);
      current.elementIds.push(element.id, ...(element.source_element_ids ?? []));
    }
  }
  return sections;
}
