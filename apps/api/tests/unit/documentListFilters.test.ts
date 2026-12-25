import { buildDocumentListQuery, buildDocumentSearchQuery, clearDocumentFilterFacets, countActiveDocumentFilters, countDocumentFilterFacets, emptyDocumentListFilters, isDefaultDocumentListFilters, shouldShowDocumentFilterReset } from "../../../web/src/components/documentListFilters";
import { buildDocumentSearchSources, documentHighlightQuery, searchDocumentSources } from "../../../web/src/components/documentSearchQuery";
import { FILE_TYPE_FILTER_GROUPS, FILE_TYPES } from "@document-rag/contracts";

describe("document list filter query", () => {
  it("covers every supported file type exactly once in the shared filter catalog", () => {
    const groupedTypes = FILE_TYPE_FILTER_GROUPS.flatMap((group) => [...group.fileTypes]);
    expect([...groupedTypes].sort()).toEqual([...FILE_TYPES].sort());
    expect(new Set(groupedTypes).size).toBe(groupedTypes.length);
  });

  it("exposes PDF, DOCX and XLSX as the visible filter options", () => {
    expect(FILE_TYPE_FILTER_GROUPS.map((group) => group.label)).toEqual(["PDF", "DOCX", "XLSX", "TXT / MD"]);
  });

  it("omits empty filters and always sends pagination", () => {
    expect(buildDocumentListQuery(emptyDocumentListFilters, 2, 10)).toBe("page=2&limit=10&sort_by=updated_at&sort_order=desc");
    expect(countActiveDocumentFilters(emptyDocumentListFilters)).toBe(0);
    expect(isDefaultDocumentListFilters(emptyDocumentListFilters)).toBe(true);
  });

  it("counts active filter dimensions and treats a date range as one condition", () => {
    const filters = { ...emptyDocumentListFilters, query: "   ", departmentId: "department", fileTypeGroup: "WORD" as const, createdFrom: "2026-09-01", createdTo: "2026-09-10" };
    expect(countActiveDocumentFilters(filters)).toBe(3);
    expect(isDefaultDocumentListFilters(filters)).toBe(false);
    expect(isDefaultDocumentListFilters({ ...emptyDocumentListFilters, sortBy: "title", sortOrder: "asc" })).toBe(false);
  });

  it("shows reset only when draft or applied filters differ from defaults", () => {
    expect(shouldShowDocumentFilterReset(emptyDocumentListFilters, emptyDocumentListFilters)).toBe(false);
    expect(shouldShowDocumentFilterReset(
      { ...emptyDocumentListFilters, departmentId: "department" },
      emptyDocumentListFilters
    )).toBe(true);
    expect(shouldShowDocumentFilterReset(
      emptyDocumentListFilters,
      { ...emptyDocumentListFilters, query: "quy trình" }
    )).toBe(true);
  });

  it("clears facets without clearing the keyword or resetting the sort", () => {
    const filters = {
      ...emptyDocumentListFilters, query: "Quy trình", sortBy: "title" as const, sortOrder: "asc" as const,
      departmentId: "department", categoryId: "category", status: "READY", fileTypeGroup: "PDF" as const,
    };
    expect(countDocumentFilterFacets(filters)).toBe(4);
    const cleared = clearDocumentFilterFacets(filters);
    expect(cleared).toEqual({ ...emptyDocumentListFilters, query: "Quy trình", sortBy: "title", sortOrder: "asc" });
    expect(countDocumentFilterFacets(cleared)).toBe(0);
  });

  it("treats recent and bookmarked documents as exclusive personal views", () => {
    for (const personalView of ["recent", "bookmarks"] as const) {
      const filters = { ...emptyDocumentListFilters, personalView };
      expect(countActiveDocumentFilters(filters)).toBe(1);
      expect(isDefaultDocumentListFilters(filters)).toBe(false);
      expect(shouldShowDocumentFilterReset(filters, emptyDocumentListFilters)).toBe(true);
      expect(buildDocumentListQuery(filters, 1)).not.toContain("personalView");
    }
  });

  it("serializes metadata filters and full local date boundaries", () => {
    const query = new URLSearchParams(buildDocumentListQuery({
      ...emptyDocumentListFilters,
      query: "  quy trình  ", departmentId: "department", categoryId: "category",
      status: "READY", fileTypeGroup: "SPREADSHEET", accessLevel: "PUBLIC",
      createdFrom: "2026-08-01", createdTo: "2026-08-31", sortBy: "title", sortOrder: "asc"
    }, 1));
    expect(Object.fromEntries(query)).toEqual(expect.objectContaining({
      page: "1", limit: "20", query: "quy trình", search_by: "title_or_code", department_id: "department",
      category_id: "category", status: "READY", access_level: "PUBLIC",
      sort_by: "title", sort_order: "asc"
    }));
    expect(query.getAll("file_types")).toEqual(["XLS", "XLSX"]);
    expect(new Date(query.get("created_from")!).getTime()).toBe(new Date("2026-08-01T00:00:00").getTime());
    expect(new Date(query.get("created_to")!).getTime()).toBe(new Date("2026-08-31T23:59:59.999").getTime());
  });

  it("builds keyword search over document names and content with supported filters", () => {
    const query = new URLSearchParams(buildDocumentSearchQuery({
      ...emptyDocumentListFilters,
      query: "  quy trình nghỉ phép  ", departmentId: "department", categoryId: "category", fileTypeGroup: "SPREADSHEET",
    }, 2, 10));
    expect(Object.fromEntries(query)).toEqual(expect.objectContaining({
      query: "quy trình nghỉ phép", mode: "KEYWORD", page: "2", limit: "10", department_id: "department", category_id: "category",
    }));
    expect(query.getAll("file_types")).toEqual(["XLS", "XLSX"]);
    expect(query.has("sort_by")).toBe(false);
  });
});

describe("document content keyword matching", () => {
  it("keeps relative keywords unquoted", () => {
    expect(documentHighlightQuery("  quy   trình  ", "RELATIVE")).toBe("quy trình");
  });

  it("wraps an exact phrase and normalizes user quotes", () => {
    expect(documentHighlightQuery('"Sông Đà"', "EXACT")).toBe('"Sông Đà"');
  });

  it("builds result metadata with section, page and excerpt", () => {
    const sources = buildDocumentSearchSources({ pages: [{ pageNumber: 3, elements: [
      { id: "heading", order: 1, type: "heading", text: "Mục 2 Tuyển dụng", heading_number: "2", heading_title: "Tuyển dụng" },
      { id: "paragraph", order: 2, type: "paragraph", text: "Quy trình tuyển dụng áp dụng cho toàn công ty." }
    ] }] }, "");
    expect(searchDocumentSources(sources, "quy trình", "EXACT")).toEqual([expect.objectContaining({
      elementIds: ["paragraph"], pageNumber: 3, sectionName: "2 Tuyển dụng", excerpt: "Quy trình tuyển dụng áp dụng cho toàn công ty."
    })]);
  });
});
