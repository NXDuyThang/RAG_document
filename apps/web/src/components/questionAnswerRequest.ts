export interface RagQuestionRequest {
  question: string;
  session_id?: string;
  context_chat_id?: string;
  filters?: { document_ids: string[] };
}

export function buildRagQuestionRequest(
  question: string,
  options: {
    sessionId?: string;
    contextChatId?: string;
    documentId?: string;
  } = {},
): RagQuestionRequest {
  return {
    question,
    ...(options.sessionId ? { session_id: options.sessionId } : {}),
    ...(options.contextChatId ? { context_chat_id: options.contextChatId } : {}),
    ...(options.documentId
      ? { filters: { document_ids: [options.documentId] } }
      : {}),
  };
}
