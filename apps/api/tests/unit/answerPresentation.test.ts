import { answerTableCells, parseAnswer } from "../../../web/src/components/answerPresentation";

describe("chat answer presentation", () => {
  it("recognizes mixed answer blocks without changing their order or content", () => {
    expect(parseAnswer("## Tổng quan\nCó **hai** mục.\n\n- Mục A\n- Mục B\n\n> Lưu ý\n\n3. Bước ba\n4. Bước bốn")).toEqual([
      { type: "heading", level: 2, text: "Tổng quan" },
      { type: "paragraph", text: "Có **hai** mục." },
      { type: "list", ordered: false, start: 1, items: ["Mục A", "Mục B"] },
      { type: "quote", text: "Lưu ý" },
      { type: "list", ordered: true, start: 3, items: ["Bước ba", "Bước bốn"] },
    ]);
  });

  it("detects tables with optional outer pipes and column alignment", () => {
    expect(parseAnswer("Tên | Số lượng\r\n:--- | ---:\r\nPhòng A | 12\r\nPhòng B | 0")).toEqual([
      { type: "table", headers: ["Tên", "Số lượng"], rows: [["Phòng A", "12"], ["Phòng B", "0"]], align: ["left", "right"] },
    ]);
    expect(parseAnswer("| A | B |\n| :---: | --- |\n| 1 | |" )[0]).toMatchObject({ type: "table", rows: [["1", ""]], align: ["center", "left"] });
  });

  it("preserves escaped pipes, inline code and empty cells", () => {
    expect(answerTableCells("| A \\| B | `x|y` | |" )).toEqual(["A | B", "`x|y`", ""]);
    expect(answerTableCells("| ``x`|y`` | z |" )).toEqual(["``x`|y``", "z"]);
    expect(answerTableCells("a | b\\|")).toEqual(["a", "b|"]);
  });

  it("leaves ordinary pipes and invalid table syntax as text", () => {
    expect(parseAnswer("A | B\n--- | sai\n1 | 2")).toEqual([{ type: "paragraph", text: "A | B\n--- | sai\n1 | 2" }]);
    expect(parseAnswer("A | B\n--- | --- | ---")[0]?.type).toBe("paragraph");
  });

  it("keeps malformed rows visible rather than dropping extra values", () => {
    expect(parseAnswer("A | B\n--- | ---\n1 | 2 | quan trọng\nKết thúc")).toEqual([
      { type: "table", headers: ["A", "B"], rows: [], align: ["left", "left"] },
      { type: "paragraph", text: "1 | 2 | quan trọng\nKết thúc" },
    ]);
  });

  it("preserves fenced code verbatim, including apparent tables and unclosed fences", () => {
    expect(parseAnswer("```text\nA | B\n--- | ---\n<script>alert(1)</script>\n```\nTiếp theo")).toEqual([
      { type: "code", language: "text", text: "A | B\n--- | ---\n<script>alert(1)</script>" },
      { type: "paragraph", text: "Tiếp theo" },
    ]);
    expect(parseAnswer("~~~\nchưa đóng")).toEqual([{ type: "code", language: "", text: "chưa đóng" }]);
  });

  it("handles blank content and repeat rendering deterministically", () => {
    expect(parseAnswer(" \n\r\n")).toEqual([]);
    const answer = "# Xin chào\n\nNội dung lịch sử";
    expect(parseAnswer(answer)).toEqual(parseAnswer(answer));
  });

  it("treats HTML and model-supplied links as literal text", () => {
    const text = '<img src=x onerror=alert(1)> [mở](javascript:alert(1))';
    expect(parseAnswer(text)).toEqual([{ type: "paragraph", text }]);
  });
});
