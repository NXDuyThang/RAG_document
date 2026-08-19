import type { StructuredDocument, StructuredElement } from "./types";

export class SemanticConverter {
  convert(document: StructuredDocument): { text: string; elementIds: string[]; elementType: string; page: number }[] {
    const semanticChunks: { text: string; elementIds: string[]; elementType: string; page: number }[] = [];

    for (const page of document.pages) {
      for (const element of page.elements) {
        let semanticText = "";

        if (element.type === "heading") {
          semanticText = `Tiêu đề: ${element.text}`;
        } else if (element.type === "paragraph") {
          semanticText = element.text || "";
        } else if (element.type === "table" && element.rows) {
          const rows = element.rows;
          if (rows.length > 1) {
            const header = rows[0] as string[];
            const dataRows = rows.slice(1);
            semanticText = "Bảng dữ liệu:\n" + dataRows.map(row => {
              return header.map((colName, index) => `${colName}: ${row[index] || ""}`).join(", ");
            }).join(".\n");
          } else {
            semanticText = element.text || "";
          }
        } else {
          semanticText = element.text || "";
        }

        if (semanticText.trim()) {
          semanticChunks.push({
            text: semanticText.trim(),
            elementIds: [element.id],
            elementType: element.type,
            page: page.pageNumber
          });
        }
      }
    }

    return semanticChunks;
  }
}
