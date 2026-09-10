export type DocumentViewMode = "grid" | "list";

export const DOCUMENT_VIEW_STORAGE_KEY = "document_view_mode";

export function parseDocumentViewMode(value: unknown): DocumentViewMode {
  return value === "list" ? "list" : "grid";
}

export function readDocumentViewPreference(storage?: Pick<Storage, "getItem">): DocumentViewMode {
  try { return parseDocumentViewMode(storage?.getItem(DOCUMENT_VIEW_STORAGE_KEY)); }
  catch { return "grid"; }
}

export function storeDocumentViewPreference(mode: DocumentViewMode, storage?: Pick<Storage, "setItem">): void {
  try { storage?.setItem(DOCUMENT_VIEW_STORAGE_KEY, mode); } catch { /* Storage may be unavailable. */ }
}

export function formatDocumentFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
}

export function formatDocumentDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" }).format(date);
}
