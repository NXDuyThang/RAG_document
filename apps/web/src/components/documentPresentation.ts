import type { CSSProperties } from "react";

export function usesLeftAlignedDocumentPresentation(fileType: string | undefined): boolean {
  return fileType === "PDF" || fileType === "DOC" || fileType === "DOCX";
}

export function forceLeftAlignedStyle(style: CSSProperties, enabled: boolean): CSSProperties {
  return enabled ? { ...style, textAlign: "left" } : style;
}
