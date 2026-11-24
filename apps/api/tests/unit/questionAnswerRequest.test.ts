import { buildRagQuestionRequest, isRepeatedRagQuestion } from "../../../web/src/components/questionAnswerRequest";

describe("question answer request", () => {
  it("keeps the standalone workspace request unfiltered", () => {
    expect(buildRagQuestionRequest("Có bao nhiêu tài liệu?")).toEqual({
      question: "Có bao nhiêu tài liệu?",
    });
  });

  it("scopes the first embedded question to the open document", () => {
    expect(
      buildRagQuestionRequest("Nội dung chính là gì?", {
        documentId: "64b000000000000000000001",
      }),
    ).toEqual({
      question: "Nội dung chính là gì?",
      filters: { document_ids: ["64b000000000000000000001"] },
    });
  });

  it("keeps the document scope on a follow-up question", () => {
    expect(
      buildRagQuestionRequest("Giải thích rõ hơn", {
        sessionId: "session-1",
        contextChatId: "64b000000000000000000002",
        documentId: "64b000000000000000000001",
      }),
    ).toEqual({
      question: "Giải thích rõ hơn",
      session_id: "session-1",
      context_chat_id: "64b000000000000000000002",
      filters: { document_ids: ["64b000000000000000000001"] },
    });
  });
});

describe("repeated questions", () => {
  const question = "Các điểm chính của tài liệu này là gì?";

  it("recognizes a previously answered question despite case, whitespace and Unicode differences", () => {
    const repeated = `  ${question.toUpperCase().normalize("NFD").replace(/ /g, "  ")}\n`;
    expect(isRepeatedRagQuestion(repeated, question, "COMPLETED")).toBe(true);
    expect(isRepeatedRagQuestion(question, question, "CATALOG")).toBe(true);
  });

  it("allows a different question or a retry without an earlier answer", () => {
    expect(isRepeatedRagQuestion("Các thời hạn là gì?", question, "COMPLETED")).toBe(false);
    expect(isRepeatedRagQuestion(question, question, "FAILED")).toBe(false);
    expect(isRepeatedRagQuestion(question, question, "NO_CONTEXT")).toBe(false);
    expect(isRepeatedRagQuestion(question, question)).toBe(false);
  });
});
