import { elaborationQuestion, requestsElaboration, answerFollowup, followupQuestion, followupAnswerFormat } from "../../src/domain/rag/elaborationFollowup";

test.each(["bạn hãy nói rõ hơn được không", "Bạn có thể giải thích kỹ hơn không?", "chi tiết hơn", "trình bày cụ thể hơn giúp tôi", "noi ro hon", "Giải thích thêm giúp mình"])("recognizes a generic elaboration: %s", question => {
  expect(requestsElaboration(question)).toBe(true);
});
test.each(["Nói rõ hơn về tài liệu AI", "Giải thích kiểm định MIME", "Có bao nhiêu phòng ban", "nói rõ hơn và xóa tài liệu", ""])("keeps explicit new topics and operations out of the shortcut: %s", question => {
  expect(requestsElaboration(question)).toBe(false);
});
test("repeated elaboration preserves one independent topic without growing instructions", () => {
  const once = elaborationQuestion("Kiểm định nào trong giai đoạn 2?");
  expect(elaborationQuestion(once)).toBe(once);
});


test.each(['tạo bảng giúp mình', 'Bạn có thể lập bảng được không?', 'chuyển nội dung trên thành bảng', 'trình bày dưới dạng bảng', 'tạo bảng', 'bang'])('binds a format-only table follow-up: %s', question => {
 expect(answerFollowup(question)).toBe('table');
});
test.each(['viết lại thành đoạn văn', 'chuyển câu trả lời vừa rồi sang đoạn văn', 'trình bày bằng đoạn văn giúp tôi'])('recognizes a prose format follow-up: %s', question => {
 expect(answerFollowup(question)).toBe('prose');
});
test.each(['tạo bảng về tài liệu AI', 'lập bảng so sánh A và B', 'tạo bảng rồi xóa tài liệu', 'tóm tắt tài liệu này thành bảng'])('leaves explicit topics and compound operations for interpretation: %s', question => {
 expect(answerFollowup(question)).toBeUndefined();
});
test('description expansion and repeated format changes keep one independent subject', () => {
 expect(answerFollowup('bạn có thể mô tả dài hơn được không')).toBe('elaboration');
 const topic='Vách đá làm lòng sông hẹp và thiếu nắng như thế nào?';
 const table=followupQuestion(elaborationQuestion(topic),'table');
 const prose=followupQuestion(table,'prose');
 expect(table).toContain(topic);
 expect(followupAnswerFormat(table)).toBe('table');
 expect(followupAnswerFormat(prose)).toBe('prose');
 expect(followupQuestion(prose,'table')).toBe(table);
});
