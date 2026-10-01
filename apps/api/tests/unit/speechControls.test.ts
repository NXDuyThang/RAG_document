import { buildSpeechDocumentLines, buildSpeechSegments, estimateSpeechSeconds, pickEnglishVoice, pickVietnameseVoice, splitSpeechText, vietnameseVoices } from "../../../web/src/components/speechVoice";

describe("browser speech voice selection", () => {
  const voices = [
    { lang: "en-US", default: true, name: "English" },
    { lang: "vi", name: "Vietnamese" },
    { lang: "vi-VN", name: "Vietnamese Vietnam" },
  ];

  it("prefers the exact Vietnamese locale", () => {
    expect(pickVietnameseVoice(voices)?.name).toBe("Vietnamese Vietnam");
  });

  it("falls back to a Vietnamese language voice, then the browser default", () => {
    expect(pickVietnameseVoice(voices.slice(0, 2))?.name).toBe("Vietnamese");
    expect(pickVietnameseVoice(voices.slice(0, 1))?.name).toBe("English");
  });

  it("returns undefined when the browser has no voices", () => {
    expect(pickVietnameseVoice([])).toBeUndefined();
  });

  it("only offers Vietnamese voices and independently selects an English voice", () => {
    expect(vietnameseVoices(voices).map((voice) => voice.name)).toEqual(["Vietnamese", "Vietnamese Vietnam"]);
    expect(pickEnglishVoice(voices)?.name).toBe("English");
  });

  it("switches common English terms to English and expands Vietnamese abbreviations", () => {
    expect(buildSpeechSegments("Hệ thống AI upload PDF cho UBND TP.")).toEqual([
      { text: "Hệ thống", lang: "vi-VN" },
      { text: "A I upload P D F", lang: "en-US" },
      { text: "cho Ủy ban nhân dân Thành phố", lang: "vi-VN" },
    ]);
    expect(buildSpeechSegments("Mã CV-123 và QĐ-ABC")).toEqual([
      { text: "Mã xê vê, một hai ba và Quyết định, a bê xê", lang: "vi-VN" },
    ]);
  });

  it("splits long document text into bounded speech chunks without losing words", () => {
    const text = "Đây là câu đầu tiên. " + Array.from({ length: 80 }, (_, index) => `từ${index}`).join(" ");
    const chunks = splitSpeechText(text, 80);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((chunk) => chunk.length <= 80)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(text.trim());
  });

  it("estimates seek duration from word count and playback rate", () => {
    const text = Array.from({ length: 150 }, () => "từ").join(" ");
    expect(estimateSpeechSeconds(text)).toBe(60);
    expect(estimateSpeechSeconds(text, 2)).toBe(30);
    expect(estimateSpeechSeconds("   ")).toBe(0);
  });

  it("preserves headings, paragraphs, lists and table rows for the audio transcript", () => {
    const lines = buildSpeechDocumentLines({ documentId: "doc", type: "structured_document", parserVersion: "test", pages: [{ pageNumber: 1, width: 1, height: 1, elements: [
      { id: "h", order: 1, type: "heading", text: "Tiêu đề", heading_level: 2 },
      { id: "p", order: 2, type: "paragraph", text: "Nội dung" },
      { id: "l", order: 3, type: "list", text: "Mục một" },
      { id: "t", order: 4, type: "table", rows: [["Mã", "Tên"]] },
    ] }] }, "");
    expect(lines.map(({ type, text }) => ({ type, text }))).toEqual([
      { type: "heading", text: "Tiêu đề" }, { type: "paragraph", text: "Nội dung" }, { type: "list", text: "Mục một" }, { type: "table", text: "Mã — Tên" },
    ]);
  });

  it("keeps every raw table column when normalized cells only cover part of a row", () => {
    const document = { documentId: "doc", type: "structured_document" as const, parserVersion: "test", pages: [{ pageNumber: 1, width: 1, height: 1, elements: [{ id: "t", order: 1, type: "table" as const, normalized_rows: [{ id: "r", type: "data" as const, page: 1, source_element_id: "t", source_row_index: 0, raw_cells: ["01", "Nguyễn Văn A", "Kế toán"], normalization_status: "normalized" as const, cells: [{ column: 2, text: "Nguyễn Văn A", rowspan: 1, colspan: 1 }] }] }] }] };
    expect(buildSpeechDocumentLines(document, "")[0]?.text).toBe("01 — Nguyễn Văn A — Kế toán");
  });

  it("joins standalone numeric, alphabetic and Roman list markers with their following content", () => {
    const document = { documentId: "doc", type: "structured_document" as const, parserVersion: "test", pages: [{ pageNumber: 1, width: 1, height: 1, elements: [
      { id: "m1", order: 1, type: "list" as const, text: "1." }, { id: "p1", order: 2, type: "paragraph" as const, text: "Mục tiếng Việt" },
      { id: "m2", order: 3, type: "paragraph" as const, text: "a)" }, { id: "p2", order: 4, type: "paragraph" as const, text: "API được sử dụng" },
      { id: "m3", order: 5, type: "paragraph" as const, text: "II." }, { id: "p3", order: 6, type: "paragraph" as const, text: "Phạm vi áp dụng" },
      { id: "m4", order: 7, type: "paragraph" as const, text: "b" }, { id: "p4", order: 8, type: "paragraph" as const, text: "Dòng không có dấu chấm" },
    ] }] };
    expect(buildSpeechDocumentLines(document, "").map((line) => line.text)).toEqual(["1. Mục tiếng Việt", "a) API được sử dụng", "II. Phạm vi áp dụng", "b Dòng không có dấu chấm"]);
  });
});
