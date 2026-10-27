import { buildRagQuestionRequest } from "../../../web/src/components/questionAnswerRequest";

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
