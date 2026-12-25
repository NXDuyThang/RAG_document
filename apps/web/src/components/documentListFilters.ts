import { FILE_TYPE_FILTER_GROUPS, FileTypeFilterGroupId } from "@document-rag/contracts";

export interface DocumentListFilterValues {
  personalView: "" | "recent" | "bookmarks";
  query: string;
  departmentId: string;
  categoryId: string;
  status: string;
  fileTypeGroup: FileTypeFilterGroupId | "";
  accessLevel: string;
  createdFrom: string;
  createdTo: string;
  sortBy: "updated_at" | "created_at" | "title";
  sortOrder: "asc" | "desc";
}

export const emptyDocumentListFilters: DocumentListFilterValues = {
  personalView: "", query: "", departmentId: "", categoryId: "", status: "",
  fileTypeGroup: "", accessLevel: "", createdFrom: "", createdTo: "",
  sortBy: "updated_at", sortOrder: "desc"
};

export function readPersonalDocumentView(value: string | null): DocumentListFilterValues["personalView"] {
  return value === "recent" || value === "bookmarks" ? value : "";
}

export function clearDocumentFilterFacets(filters: DocumentListFilterValues): DocumentListFilterValues {
  return { ...emptyDocumentListFilters, query: filters.query, sortBy: filters.sortBy, sortOrder: filters.sortOrder };
}

export function countDocumentFilterFacets(filters: DocumentListFilterValues): number {
  return countActiveDocumentFilters({ ...filters, query: "" });
}

export function countActiveDocumentFilters(filters: DocumentListFilterValues): number {
  return [
    filters.personalView, filters.query.trim(), filters.departmentId, filters.categoryId, filters.status,
    filters.fileTypeGroup, filters.accessLevel, filters.createdFrom || filters.createdTo,
  ].filter(Boolean).length;
}

export function isDefaultDocumentListFilters(filters: DocumentListFilterValues): boolean {
  return countActiveDocumentFilters(filters) === 0
    && filters.sortBy === emptyDocumentListFilters.sortBy
    && filters.sortOrder === emptyDocumentListFilters.sortOrder;
}

export function shouldShowDocumentFilterReset(draft: DocumentListFilterValues, applied: DocumentListFilterValues): boolean {
  return !isDefaultDocumentListFilters(draft) || !isDefaultDocumentListFilters(applied);
}

export function buildDocumentListQuery(filters: DocumentListFilterValues, page: number, limit = 20): string {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  params.set("sort_by", filters.sortBy);
  params.set("sort_order", filters.sortOrder);
  const query = filters.query.trim();
  if (query) params.set("search_by", "title_or_code");
  const values: Array<[string, string]> = [
    ["query", query], ["department_id", filters.departmentId],
    ["category_id", filters.categoryId], ["status", filters.status],
    ["access_level", filters.accessLevel]
  ];
  for (const [key, value] of values) if (value) params.set(key, value);
  const fileTypeGroup = FILE_TYPE_FILTER_GROUPS.find((group) => group.id === filters.fileTypeGroup);
  for (const fileType of fileTypeGroup?.fileTypes ?? []) params.append("file_types", fileType);
  if (filters.createdFrom) params.set("created_from", new Date(`${filters.createdFrom}T00:00:00`).toISOString());
  if (filters.createdTo) params.set("created_to", new Date(`${filters.createdTo}T23:59:59.999`).toISOString());
  return params.toString();
}

export function buildDocumentSearchQuery(filters: DocumentListFilterValues, page: number, limit = 20): string {
  const params = new URLSearchParams({ query: filters.query.trim(), mode: "KEYWORD", page: String(page), limit: String(limit) });
  if (filters.departmentId) params.set("department_id", filters.departmentId);
  if (filters.categoryId) params.set("category_id", filters.categoryId);
  const fileTypeGroup = FILE_TYPE_FILTER_GROUPS.find((group) => group.id === filters.fileTypeGroup);
  for (const fileType of fileTypeGroup?.fileTypes ?? []) params.append("file_types", fileType);
  return params.toString();
}
