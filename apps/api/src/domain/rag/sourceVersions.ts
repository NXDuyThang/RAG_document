import type { ChatRecordInput } from "./types";
import type { SearchDocument } from "../search/types";

export function sameDocumentSource(original: SearchDocument, current?: SearchDocument): boolean {
  return Boolean(current) && (original.file_revision ?? 0) === (current!.file_revision ?? 0);
}
/** Keep old turns in history, but never use their answers as current-file evidence. */
export function hasStaleFileSources(chat: ChatRecordInput, documents: readonly SearchDocument[], sourceIds: readonly string[] = []): boolean {
  const context = chat.conversation_context;
  const ids = new Set([...sourceIds,...(chat.answer_document_ids ?? []), ...chat.citations.flatMap((item) => [item.document_id, ...(item.related_document_id ? [item.related_document_id] : [])]),
    ...(context?.document_ids ?? []), ...(context?.listed_document_ids ?? []), ...(context?.filters?.document_ids ?? []), ...(context?.summary_task?.document_ids ?? [])]);
  return documents.some((document) => ids.has(document.id) && document.file_updated_at && document.file_updated_at.getTime() > (chat.source_read_at ?? chat.created_at).getTime());
}
