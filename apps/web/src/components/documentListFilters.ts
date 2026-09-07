export interface DocumentListFilterValues {
  query: string;
  departmentId: string;
  categoryId: string;
  status: string;
  fileType: string;
  accessLevel: string;
  createdFrom: string;
  createdTo: string;
}

export const emptyDocumentListFilters: DocumentListFilterValues = {
  query: "", departmentId: "", categoryId: "", status: "",
  fileType: "", accessLevel: "", createdFrom: "", createdTo: ""
};

export function buildDocumentListQuery(filters: DocumentListFilterValues, page: number, limit = 20): string {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  const values: Array<[string, string]> = [
    ["query", filters.query.trim()], ["department_id", filters.departmentId],
    ["category_id", filters.categoryId], ["status", filters.status],
    ["file_type", filters.fileType], ["access_level", filters.accessLevel]
  ];
  for (const [key, value] of values) if (value) params.set(key, value);
  if (filters.createdFrom) params.set("created_from", new Date(`${filters.createdFrom}T00:00:00`).toISOString());
  if (filters.createdTo) params.set("created_to", new Date(`${filters.createdTo}T23:59:59.999`).toISOString());
  return params.toString();
}
