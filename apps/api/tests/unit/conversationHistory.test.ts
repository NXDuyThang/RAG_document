import { fitHistoryEntry, packHistoryEntries } from "../../src/domain/rag/conversationHistory";

test("keeps a short verified turn intact without mutating it", () => {
  const entry = { question: "Hỏi gì?", answer: "1. Nhận hồ sơ\n2. Kiểm tra MIME", status: "COMPLETED" };
  expect(fitHistoryEntry(entry, 500, 200)).toEqual(entry);
  expect(entry).not.toHaveProperty("answer_truncated");
});
test("retains the newest question and the answer prefix instead of dropping a long turn", () => {
  const entry = { question: "Những bước nào?", answer: "1. Nhận hồ sơ\n2. Kiểm tra MIME\n" + "dài ".repeat(1000) };
  const result = fitHistoryEntry(entry, 300, 100)!;
  expect(result).toMatchObject({ question: entry.question, answer_truncated: true });
  expect(result.answer).toContain("2. Kiểm tra MIME");
  expect(JSON.stringify(result).length).toBeLessThanOrEqual(300);
});
test.each([80, 100, 150, 250])("bounds serialized escaping and preserves Unicode at budget %s", budget => {
  const result = fitHistoryEntry({ question: "Ý 2?", answer: '🙂\n"\\'.repeat(200) }, budget, 1000)!;
  expect(JSON.stringify(result).length).toBeLessThanOrEqual(budget);
  expect(JSON.stringify(result)).not.toMatch(/\\ud[89ab][0-9a-f]{2}/iu);
});
test("cannot pack metadata exceeding the budget or manufacture answer content", () => {
  expect(fitHistoryEntry({ question: "x".repeat(1000) }, 50, 20)).toBeUndefined();
  expect(fitHistoryEntry({ question: "x", answer: "secret" }, 0, 20)).toBeUndefined();
  expect(fitHistoryEntry({ question: "x" }, 50, 20)).toEqual({ question: "x" });
});

test("reserves room for ten questions even when older answers all require truncation", () => {
  const entries = Array.from({ length: 10 }, (_, index) => ({ question: `Câu ${index + 1}?`, answer: 'Trả lời "dài" và có dấu.\n'.repeat(100) }));
  const packed = packHistoryEntries(entries, 12000, 1200);
  expect(packed.map((entry) => entry.question)).toEqual(entries.map((entry) => entry.question));
  expect(packed.every((entry) => entry.answer_truncated === true)).toBe(true);
  expect(JSON.stringify(packed).length).toBeLessThanOrEqual(12000);
});
