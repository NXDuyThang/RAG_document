import { cleanSummarySourceLabels, isProseSummary, summaryFormat } from "../../src/domain/rag/documentSummaryScope";

const sources = [{ key: "C1", title: "Báo cáo", code: "BC", content: "Nội dung báo cáo." }, { key: "C2", title: "Quy trình", code: "QT", content: "Nội dung quy trình." }];
test("chooses prose for one source and a table for multiple sources", () => {
  expect(summaryFormat(1)).toBe("prose"); expect(summaryFormat(2)).toBe("table"); expect(summaryFormat(4)).toBe("table");
});
test("removes internal annotations and resolves bare source placeholders to real titles", () => {
  expect(cleanSummarySourceLabels("Báo cáo (C1) có nội dung chính [C1, C2]. Quy trình 【C2】 áp dụng.", sources)).toBe("Báo cáo có nội dung chính. Quy trình áp dụng.");
  expect(cleanSummarySourceLabels("| Tài liệu | Tóm tắt |\n| --- | --- |\n| C1 | Nội dung |\n| C2 | Quy định |", sources)).toContain("| Báo cáo | Nội dung |");
});
test("does not destroy real document codes, authored terms or unrelated identifiers", () => {
  expect(cleanSummarySourceLabels("Điện áp tại C1 và C10.", [{ ...sources[0]!, content: "Điện áp tại C1." }])).toBe("Điện áp tại C1 và C10.");
  expect(cleanSummarySourceLabels("Tài liệu C1 (C1).", [{ ...sources[0]!, code: "C1" }])).toBe("Tài liệu C1 (C1).");
  expect(cleanSummarySourceLabels("C10 và XC1.", sources)).toBe("C10 và XC1.");
});
test.each(["# Tiêu đề\nNội dung", "- Nội dung", "1. Nội dung", "| A | B |\n| --- | --- |\n| X | Y |"])("rejects non-prose single-document summaries: %s", (answer) => {
  expect(isProseSummary(answer)).toBe(false);
});
test("accepts natural paragraphs without removing meaningful numbers", () => {
  expect(isProseSummary("Báo cáo năm 2026 nêu 3 kết quả.\n\nCác công việc tiếp theo được phân công rõ.")).toBe(true);
});
