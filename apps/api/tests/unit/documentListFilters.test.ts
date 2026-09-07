import { buildDocumentListQuery, emptyDocumentListFilters } from "../../../web/src/components/documentListFilters";
import { buildDocumentSearchSources, documentHighlightQuery, searchDocumentSources } from "../../../web/src/components/documentSearchQuery";

describe("document list filter query", () => {
  it("omits empty filters and always sends pagination", () => {
    expect(buildDocumentListQuery(emptyDocumentListFilters, 2, 10)).toBe("page=2&limit=10");
  });

  it("serializes metadata filters and full local date boundaries", () => {
    const query = new URLSearchParams(buildDocumentListQuery({
      ...emptyDocumentListFilters,
      query: "  quy trình  ", departmentId: "department", categoryId: "category",
      status: "READY", fileType: "PDF", accessLevel: "PUBLIC",
      createdFrom: "2026-08-01", createdTo: "2026-08-31"
    }, 1));
    expect(Object.fromEntries(query)).toEqual(expect.objectContaining({
      page: "1", limit: "20", query: "quy trình", department_id: "department",
      category_id: "category", status: "READY", file_type: "PDF", access_level: "PUBLIC"
    }));
    expect(new Date(query.get("created_from")!).getTime()).toBe(new Date("2026-08-01T00:00:00").getTime());
    expect(new Date(query.get("created_to")!).getTime()).toBe(new Date("2026-08-31T23:59:59.999").getTime());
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
