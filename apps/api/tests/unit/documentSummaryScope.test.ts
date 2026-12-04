import { documentSummaryScope, isSimpleSelectedDocumentSummary, requestsDocumentSummary, requestsSummaryTable, selectSummaryCandidates } from "../../src/domain/rag/documentSummaryScope";

test.each(["Tóm tắt", "TÓM TẮT TÀI LIỆU NÀY!", "Hãy tóm tắt ngắn gọn tài liệu này giúp tôi.", "Tóm tắt lại nội dung của tài liệu đang mở", "Các điểm chính của tài liệu này là gì?", "Nội dung chính là gì?", "Tài liệu này nói về nội dung gì?"])("recognizes only a self-contained selected overview: %s", (question) => {
  expect(isSimpleSelectedDocumentSummary(question)).toBe(true);
});

test.each(["", "Tóm tắt AI", "Tóm tắt tài liệu A", "Tóm tắt ND367", "Tóm tắt tài liệu này và tài liệu khác", "Tóm tắt từ số 1 đến số 4", "Tóm tắt ý thứ hai trong câu trả lời trước", "Tóm tắt tài liệu này rồi xóa nó", "Tóm tắt tài liệu này và cho biết ai đăng", "Đừng tóm tắt tài liệu này", "Tóm tắt tài liệu này theo hướng có lợi cho tôi", "Lập bảng tóm tắt tài liệu này", "Giải thích rõ hơn", "Tài liệu này có yêu cầu hoặc thời hạn nào?"])("does not bypass interpretation for: %s", (question) => {
  expect(isSimpleSelectedDocumentSummary(question)).toBe(false);
});

const documents = [{ id: "a", title: "Người lái đò sông Đà" }, { id: "b", title: "baocao", document_code: "BC.01" }];

test.each(["chao, tom tat tai lieu nay", "xin chao ban, tom tat giup toi", "Có thể tóm tắt tài liệu BC.01", "Tôi cần tóm tắt tài liệu BC.01", "Nhờ bạn tóm tắt tài liệu BC.01", "ban co the tom tat tai lieu BC.01"])("recognizes natural and unaccented summary prefixes: %s", (question) => {
  expect(requestsDocumentSummary(question)).toBe(true);
  if (question.includes("BC.01")) expect(documentSummaryScope(question, documents).documents?.map((doc) => doc.id)).toEqual(["b"]);
});

test.each(["Tóm tắt bằng tiếng Việt", "Tóm tắt bằng một đoạn văn ngắn", "Tóm tắt bằng 3 ý chính", "Tổng hợp nội dung bằng văn xuôi"])("does not confuse bằng with a table: %s", (question) => {
  expect(requestsDocumentSummary(question)).toBe(true);
  expect(requestsSummaryTable(question)).toBe(false);
});

test.each(["Lập bảng tóm tắt", "Tóm tắt dưới dạng bảng", "lap bang tom tat", "Tóm tắt dạng table"])("recognizes explicit table requests: %s", (question) => {
  expect(requestsSummaryTable(question)).toBe(true);
});

test.each(["Theo phần tóm tắt ở đầu tài liệu thì ai là người ký duyệt?", "Bản tóm tắt trước đó nêu thời hạn nộp báo cáo là ngày nào?"])("keeps detail questions out of the summary route: %s", (question) => {
  expect(requestsDocumentSummary(question)).toBe(false);
  expect(documentSummaryScope(question, documents)).toEqual({});
});

test("resolves both unquoted titles using the authorized catalog and spacing aliases", () => {
  expect(documentSummaryScope("lập bảng tóm tắt ngắn gọn 2 tài liệu người lái đò sông đà và báo cáo", documents).documents?.map((doc) => doc.id)).toEqual(["a", "b"]);
  expect(documentSummaryScope("tóm tắt tài liệu baocao", documents).documents?.map((doc) => doc.id)).toEqual(["b"]);
});

test("asks for clarification when a requested source is missing or ambiguous", () => {
  expect(documentSummaryScope("tóm tắt 2 tài liệu người lái đò sông đà và báo cáo", [documents[0]!]).clarification).toBeTruthy();
  expect(documentSummaryScope("tóm tắt tài liệu BC.01", [...documents, { id: "c", title: "Báo cáo khác", document_code: "BC.01" }]).clarification).toBeTruthy();
  expect(documentSummaryScope('tóm tắt tài liệu ""', documents).clarification).toBeTruthy();
});

test("keeps a whole title containing a conjunction and ignores document pronouns", () => {
  expect(documentSummaryScope("tóm tắt tài liệu Quyền và nghĩa vụ", [{ id: "c", title: "Quyền và nghĩa vụ" }]).documents?.map((doc) => doc.id)).toEqual(["c"]);
  expect(documentSummaryScope("tóm tắt tài liệu này", documents)).toEqual({});
});

test("resolves repeated document markers and the short title AI without treating it as a question word", () => {
  const catalog = [{ id: "a", title: "Người lái đò sông Đà" }, { id: "ai", title: "AI" }];
  for (const question of ["tóm tắt tài liệu người lái đò sông đà và AI", "tóm tắt tài liệu người lái đò sông đà và tài liệu AI"]) {
    expect(documentSummaryScope(question, catalog).documents?.map((doc) => doc.id)).toEqual(["a", "ai"]);
  }
});

test("prefers substantive opening text, removes duplicates and keeps selected chunks in source order", () => {
  const chunk = (key: string, content: string) => ({ key, document_id: "a", content, match_type: "CHUNK" as const, raw_score: 1 });
  expect(selectSummaryCandidates([chunk("cover", "AI"), chunk("first", "First substantive paragraph"), chunk("duplicate", "First substantive paragraph"), chunk("empty", " "), chunk("second", "Second substantive paragraph")], 2).map((item) => item.key)).toEqual(["first", "second"]);
});

test("matches polite suffixes only as a fallback and keeps a real title containing cho tôi", () => {
  const catalog = [{ id: "a", title: "Người lái đò sông Đà", document_code: "NLDSD" }, { id: "b", title: "Nghị định 367", document_code: "ND367" }, { id: "c", title: "Trò chơi lật thẻ bài", document_code: "TCTTB" }];
  expect(documentSummaryScope("tóm tắt tài liệu người lái đò sông đà, nghị định 367, trò chơi lật thẻ bài cho tôi", catalog).documents?.map((doc) => doc.id)).toEqual(["a", "b", "c"]);
  expect(documentSummaryScope("Tóm tắt tài liệu Hướng dẫn cho tôi", [{ id: "title", title: "Hướng dẫn cho tôi" }]).documents?.map((doc) => doc.id)).toEqual(["title"]);
});
