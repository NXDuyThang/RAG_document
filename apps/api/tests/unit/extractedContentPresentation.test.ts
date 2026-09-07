import { classifyExtractedTable, extractedBlockStyle, extractedSourceStyle } from "../../../web/src/components/extractedContentPresentation";

describe("AI/Search extracted-content presentation policy", () => {
  it("classifies tables from shape instead of organization-specific phrases", () => {
    expect(classifyExtractedTable([["Mã:", "QT-01"], ["Đơn vị:", "TCHC"]])).toBe("key-value");
    expect(classifyExtractedTable([["CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "Độc lập - Tự do - Hạnh phúc"]])).toBe("data");
    expect(classifyExtractedTable([["Name", "Score"], ["An", "9"]])).toBe("data");
  });

  it("drops unstable source geometry while retaining inline emphasis", () => {
    expect(extractedSourceStyle({ fontSize: 72, alignment: "right", indentLeft: 500, spaceBefore: 100, bold: true, italic: false })).toEqual({
      fontWeight: "bold",
      fontStyle: "normal",
    });
  });

  it("uses consistent semantic styles for different document wording", () => {
    expect(extractedBlockStyle("heading", 1)).toEqual(expect.objectContaining({ fontWeight: 700, textAlign: "left", fontSize: "1.5rem" }));
    expect(extractedBlockStyle("heading", 3)).toEqual(expect.objectContaining({ fontSize: "1.15rem" }));
    expect(extractedBlockStyle("paragraph")).toEqual(expect.objectContaining({ textIndent: 0, lineHeight: 1.7 }));
    expect(extractedBlockStyle("list")).toEqual(expect.objectContaining({ paddingLeft: "24px" }));
  });
});
