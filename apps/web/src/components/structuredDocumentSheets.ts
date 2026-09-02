import type { StructuredPageDto } from "@document-rag/contracts";

export interface StructuredSpreadsheetSheet {
  pageNumber: number;
  name: string;
  page: StructuredPageDto;
}

export function getStructuredSpreadsheetSheets(pages: StructuredPageDto[]): StructuredSpreadsheetSheet[] {
  return pages.flatMap((page, index) => {
    const spreadsheetElement = page.elements.find((element) => element.source_type === "spreadsheet" || Boolean(element.sheet_name));
    if (!spreadsheetElement) return [];
    return [{
      pageNumber: page.pageNumber,
      name: spreadsheetElement.sheet_name?.trim() || `Sheet ${index + 1}`,
      page,
    }];
  });
}

export function selectStructuredPages(
  pages: StructuredPageDto[],
  selectedPageNumber: number | null,
  activeElementIds: string[] = [],
): StructuredPageDto[] {
  const sheets = getStructuredSpreadsheetSheets(pages);
  if (sheets.length === 0) return pages;

  const searchSheet = activeElementIds.length > 0
    ? sheets.find(({ page }) => page.elements.some((element) => activeElementIds.includes(element.id)))
    : undefined;
  const selectedSheet = sheets.find((sheet) => sheet.pageNumber === selectedPageNumber);
  return [(searchSheet ?? selectedSheet ?? sheets[0])!.page];
}
