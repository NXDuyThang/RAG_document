"use client";

import AnimatedIcon from "./AnimatedIcon";

import React from "react";
import type { StructuredDocumentDto, StructuredElementDto } from "@document-rag/contracts";

export type ElementAlignment = "left" | "center" | "right" | "justify";
export type StructuredElement = StructuredElementDto;
export type StructuredDocument = StructuredDocumentDto;

interface StructuredDocumentEditorProps {
  value: StructuredDocument;
  disabled?: boolean;
  onChange: (value: StructuredDocument) => void;
}

const controlStyle: React.CSSProperties = {
  border: "1px solid #cbd5e1",
  borderRadius: "4px",
  background: "#fff",
  color: "#1e293b",
  colorScheme: "light",
  minHeight: "32px",
  padding: "5px 8px",
  cursor: "pointer",
};

const newId = () => typeof crypto !== "undefined" && "randomUUID" in crypto
  ? `manual-${crypto.randomUUID()}`
  : `manual-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function normalizeOrder(elements: StructuredElement[]) {
  return elements.map((element, order) => ({ ...element, order }));
}

export default function StructuredDocumentEditor({ value, disabled, onChange }: StructuredDocumentEditorProps) {
  function updatePage(pageIndex: number, updater: (elements: StructuredElement[]) => StructuredElement[]) {
    onChange({
      ...value,
      pages: value.pages.map((page, index) => index === pageIndex
        ? { ...page, elements: normalizeOrder(updater(page.elements)) }
        : page),
    });
  }

  function updateElement(pageIndex: number, elementIndex: number, patch: Partial<StructuredElement>) {
    updatePage(pageIndex, (elements) => elements.map((element, index) => index === elementIndex ? { ...element, ...patch } : element));
  }

  function changeElementType(pageIndex: number, elementIndex: number, type: StructuredElement["type"]) {
    const current = value.pages[pageIndex]?.elements[elementIndex];
    if (!current) return;
    if (type === "table") {
      updateElement(pageIndex, elementIndex, { type, rows: current.rows ?? [["", ""], ["", ""]] });
      return;
    }
    updateElement(pageIndex, elementIndex, { type, text: current.text ?? "" });
  }

  function addElement(pageIndex: number, afterIndex: number, type: "heading" | "paragraph" | "list" | "table") {
    updatePage(pageIndex, (elements) => {
      const next = [...elements];
      const element: StructuredElement = type === "table"
        ? { id: newId(), type, order: 0, rows: [["", ""], ["", ""]] }
        : { id: newId(), type, order: 0, text: "", style: { alignment: type === "heading" ? "center" : "justify", bold: type === "heading" } };
      next.splice(afterIndex + 1, 0, element);
      return next;
    });
  }

  function moveElement(pageIndex: number, elementIndex: number, offset: -1 | 1) {
    updatePage(pageIndex, (elements) => {
      const target = elementIndex + offset;
      if (target < 0 || target >= elements.length) return elements;
      const next = [...elements];
      [next[elementIndex], next[target]] = [next[target]!, next[elementIndex]!];
      return next;
    });
  }

  function updateCell(pageIndex: number, elementIndex: number, rowIndex: number, columnIndex: number, text: string) {
    const element = value.pages[pageIndex]?.elements[elementIndex];
    if (!element) return;
    const rows = (element.rows ?? []).map((row, currentRow) => row.map((cell, currentColumn) => currentRow === rowIndex && currentColumn === columnIndex ? text : cell));
    updateElement(pageIndex, elementIndex, { rows });
  }

  function addTableRow(pageIndex: number, elementIndex: number) {
    const rows = value.pages[pageIndex]?.elements[elementIndex]?.rows ?? [[""]];
    updateElement(pageIndex, elementIndex, { rows: [...rows, Array(rows[0]?.length || 1).fill("")] });
  }

  function addTableColumn(pageIndex: number, elementIndex: number) {
    const rows = value.pages[pageIndex]?.elements[elementIndex]?.rows ?? [[""]];
    updateElement(pageIndex, elementIndex, { rows: rows.map((row) => [...row, ""]) });
  }

  function removeTableRow(pageIndex: number, elementIndex: number) {
    const rows = value.pages[pageIndex]?.elements[elementIndex]?.rows ?? [];
    if (rows.length > 1) updateElement(pageIndex, elementIndex, { rows: rows.slice(0, -1) });
  }

  function removeTableColumn(pageIndex: number, elementIndex: number) {
    const rows = value.pages[pageIndex]?.elements[elementIndex]?.rows ?? [];
    if ((rows[0]?.length ?? 0) > 1) updateElement(pageIndex, elementIndex, { rows: rows.map((row) => row.slice(0, -1)) });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", background: "#dbe3ed", padding: "24px", borderRadius: "8px", maxHeight: "85vh", overflow: "auto" }}>
      {value.pages.map((page, pageIndex) => (
        <section key={page.pageNumber} aria-label={`Trang ${page.pageNumber}`} style={{ width: "min(100%, 850px)", minHeight: "900px", margin: "0 auto", padding: "56px 64px", background: "white", color: "#111827", boxShadow: "0 4px 16px rgba(15, 23, 42, 0.18)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "20px", paddingBottom: "10px", borderBottom: "1px solid #e2e8f0" }}>
            <span style={{ color: "#64748b", font: "600 13px Inter, sans-serif" }}>Trang {page.pageNumber}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              <button type="button" disabled={disabled} style={controlStyle} onClick={() => addElement(pageIndex, page.elements.length - 1, "paragraph")}>+ Đoạn</button>
              <button type="button" disabled={disabled} style={controlStyle} onClick={() => addElement(pageIndex, page.elements.length - 1, "heading")}>+ Tiêu đề</button>
              <button type="button" disabled={disabled} style={controlStyle} onClick={() => addElement(pageIndex, page.elements.length - 1, "list")}>+ Danh sách</button>
              <button type="button" disabled={disabled} style={controlStyle} onClick={() => addElement(pageIndex, page.elements.length - 1, "table")}>+ Bảng</button>
            </div>
          </div>

          {page.elements.length === 0 && <p style={{ color: "#64748b", textAlign: "center" }}>Trang trống. Hãy thêm đoạn văn, tiêu đề, danh sách hoặc bảng.</p>}

          {page.elements.map((element, elementIndex) => {
            const style = element.style ?? {};
            return (
              <div key={element.id} style={{ position: "relative", marginBottom: "12px", padding: "38px 8px 8px", border: "1px dashed #cbd5e1", borderRadius: "4px" }}>
                <div style={{ position: "absolute", top: "4px", left: "4px", right: "4px", display: "flex", gap: "4px", alignItems: "center", flexWrap: "wrap", fontFamily: "Inter, sans-serif" }}>
                  <select aria-label="Kiểu đoạn" disabled={disabled || element.type === "image"} value={element.type} style={controlStyle} onChange={(event) => changeElementType(pageIndex, elementIndex, event.target.value as StructuredElement["type"])}>
                    <option value="paragraph">Đoạn văn</option>
                    <option value="heading">Tiêu đề</option>
                    <option value="list">Danh sách</option>
                    <option value="table">Bảng</option>
                    {element.type === "image" && <option value="image">Hình ảnh</option>}
                  </select>
                  {element.type !== "table" && element.type !== "image" && (
                    <>
                      <button type="button" aria-label="In đậm" disabled={disabled} style={{ ...controlStyle, fontWeight: "bold", background: style.bold ? "#dbeafe" : "#fff" }} onClick={() => updateElement(pageIndex, elementIndex, { style: { ...style, bold: !style.bold } })}>B</button>
                      <button type="button" aria-label="In nghiêng" disabled={disabled} style={{ ...controlStyle, fontStyle: "italic", background: style.italic ? "#dbeafe" : "#fff" }} onClick={() => updateElement(pageIndex, elementIndex, { style: { ...style, italic: !style.italic } })}>I</button>
                      <button type="button" aria-label="Gạch chân" disabled={disabled} style={{ ...controlStyle, textDecoration: "underline", background: style.underline ? "#dbeafe" : "#fff" }} onClick={() => updateElement(pageIndex, elementIndex, { style: { ...style, underline: !style.underline } })}>U</button>
                      <select aria-label="Căn lề" disabled={disabled} value={style.alignment ?? "justify"} style={controlStyle} onChange={(event) => updateElement(pageIndex, elementIndex, { style: { ...style, alignment: event.target.value as ElementAlignment } })}>
                        <option value="left">Căn trái</option>
                        <option value="center">Căn giữa</option>
                        <option value="right">Căn phải</option>
                        <option value="justify">Căn đều</option>
                      </select>
                      <input aria-label="Cỡ chữ" disabled={disabled} type="number" min={8} max={72} value={style.fontSize ?? (element.type === "heading" ? 18 : 14)} style={{ ...controlStyle, width: "58px" }} onChange={(event) => updateElement(pageIndex, elementIndex, { style: { ...style, fontSize: Number(event.target.value) } })} />
                    </>
                  )}
                  <span style={{ flex: 1 }} />
                  <button type="button" aria-label="Di chuyển lên" disabled={disabled || elementIndex === 0} style={controlStyle} onClick={() => moveElement(pageIndex, elementIndex, -1)}><AnimatedIcon name="arrow" direction="up" size={20} /></button>
                  <button type="button" aria-label="Di chuyển xuống" disabled={disabled || elementIndex === page.elements.length - 1} style={controlStyle} onClick={() => moveElement(pageIndex, elementIndex, 1)}><AnimatedIcon name="arrow" direction="down" size={20} /></button>
                  <button type="button" disabled={disabled} style={{ ...controlStyle, color: "#b91c1c", borderColor: "#fca5a5" }} onClick={() => updatePage(pageIndex, (elements) => elements.filter((_, index) => index !== elementIndex))}>Xóa</button>
                </div>

                {element.type === "table" ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <tbody>
                        {(element.rows ?? []).map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {row.map((cell, columnIndex) => (
                              <td key={columnIndex} style={{ border: "1px solid #94a3b8", padding: 0 }}>
                                <textarea disabled={disabled} value={cell} onChange={(event) => updateCell(pageIndex, elementIndex, rowIndex, columnIndex, event.target.value)} style={{ width: "100%", minHeight: "58px", resize: "vertical", padding: "8px", border: 0, font: "14px 'Times New Roman', serif" }} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div style={{ display: "flex", gap: "6px", marginTop: "8px", flexWrap: "wrap" }}>
                      <button type="button" disabled={disabled} style={controlStyle} onClick={() => addTableRow(pageIndex, elementIndex)}>+ Hàng</button>
                      <button type="button" disabled={disabled} style={controlStyle} onClick={() => addTableColumn(pageIndex, elementIndex)}>+ Cột</button>
                      <button type="button" disabled={disabled || (element.rows?.length ?? 0) <= 1} style={controlStyle} onClick={() => removeTableRow(pageIndex, elementIndex)}>- Hàng cuối</button>
                      <button type="button" disabled={disabled || (element.rows?.[0]?.length ?? 0) <= 1} style={controlStyle} onClick={() => removeTableColumn(pageIndex, elementIndex)}>- Cột cuối</button>
                    </div>
                  </div>
                ) : element.type === "image" ? (
                  <p style={{ color: "#64748b" }}>Hình ảnh được giữ nguyên và chưa hỗ trợ chỉnh sửa nội dung.</p>
                ) : (
                  <textarea
                    aria-label={`Nội dung ${element.type}`}
                    disabled={disabled}
                    value={element.text ?? ""}
                    onChange={(event) => updateElement(pageIndex, elementIndex, { text: event.target.value, runs: undefined })}
                    style={{
                      width: "100%",
                      minHeight: element.type === "heading" ? "54px" : "86px",
                      resize: "vertical",
                      padding: "8px",
                      border: 0,
                      outline: "none",
                      background: "transparent",
                      color: "#111827",
                      fontFamily: "'Times New Roman', serif",
                      fontSize: `${style.fontSize ?? (element.type === "heading" ? 18 : 14)}px`,
                      fontWeight: style.bold || element.type === "heading" ? "bold" : "normal",
                      fontStyle: style.italic ? "italic" : "normal",
                      textDecoration: style.underline ? "underline" : "none",
                      textAlign: style.alignment ?? (element.type === "heading" ? "center" : "justify"),
                      lineHeight: 1.6,
                    }}
                  />
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
