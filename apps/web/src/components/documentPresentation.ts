import type { CSSProperties } from "react";

export type DocumentFileTypePresentation = { label: "PDF" | "DOC" | "DOCX" | "XLS" | "XLSX" | "TXT" | "MD" | "FILE"; iconClass: "pdf" | "doc" | "xls" };

const supportedDocumentTypes = new Set(["PDF", "DOC", "DOCX", "XLS", "XLSX", "TXT", "MD"]);

export function documentImageText(element: { media_ref?: string; text?: string }): string {
  return element.media_ref?.startsWith("docx-") ? "" : element.text ?? "";
}

export function documentFileTypePresentation(fileType: string | undefined, originalFileName?: string): DocumentFileTypePresentation {
  const normalizedType = fileType?.trim().toUpperCase();
  const extension = originalFileName?.trim().match(/\.([^.]+)$/u)?.[1]?.toUpperCase();
  const label = (normalizedType && supportedDocumentTypes.has(normalizedType) ? normalizedType : extension && supportedDocumentTypes.has(extension) ? extension : "FILE") as DocumentFileTypePresentation["label"];
  return { label, iconClass: label === "PDF" ? "pdf" : label === "XLS" || label === "XLSX" ? "xls" : "doc" };
}

export function usesLeftAlignedDocumentPresentation(fileType: string | undefined): boolean {
  return fileType === "PDF" || fileType === "DOC" || fileType === "DOCX";
}

export function isSpreadsheetDocumentType(fileType: string | undefined): boolean {
  return fileType?.trim().toUpperCase() === "XLS" || fileType?.trim().toUpperCase() === "XLSX";
}

export function forceLeftAlignedStyle(style: CSSProperties, enabled: boolean): CSSProperties {
  return enabled ? { ...style, textAlign: "left" } : style;
}
