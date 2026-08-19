import type { StructuredDocument } from "../processing/types";

export interface DocumentReference {
  sourceElementId: string;
  sourcePage: number;
  referenceText: string;
  targetDocumentCode?: string;
}

export class ReferenceExtractor {
  // Pattern to match standard document codes like QT.TCHC.03, BM.01-QT.TCHC.01
  private readonly CODE_PATTERN = /\b(?:QT\.[A-Z]+\.\d+|BM\.\d+[a-z]?-QT\.[A-Z]+\.\d+)\b/g;

  extractReferences(document: StructuredDocument): DocumentReference[] {
    const references: DocumentReference[] = [];

    for (const page of document.pages) {
      for (const element of page.elements) {
        if (!element.text) continue;

        const matches = [...element.text.matchAll(this.CODE_PATTERN)];
        for (const match of matches) {
          references.push({
            sourceElementId: element.id,
            sourcePage: page.pageNumber,
            referenceText: match[0],
            targetDocumentCode: match[0]
          });
        }
      }
    }

    return references;
  }
}
