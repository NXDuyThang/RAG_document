import type { SearchRepository } from "../search/types";
import type { ChatRecordInput } from "./types";

/** null means the complete provenance cannot be verified; do not expose the answer. */
export async function answerDocumentIds(chat: ChatRecordInput, repository: SearchRepository): Promise<string[] | null> {
  if (chat.answer_document_ids?.length) return [...new Set(chat.answer_document_ids)];
  if (chat.status !== "COMPLETED") return [...new Set(chat.citations.map((citation) => citation.document_id))];
  const expected = [...new Set(chat.retrieved_chunk_ids)];
  if (!expected.length) return null;
  const byChunk = new Map(chat.citations.map((citation) => [citation.chunk_id, citation.document_id]));
  const missing = expected.filter((id) => !byChunk.has(id));
  if (missing.length) {
    if (!repository.findChunkDocumentIds) return null;
    for (const source of await repository.findChunkDocumentIds(missing)) byChunk.set(source.chunk_id, source.document_id);
  }
  if (expected.some((id) => !byChunk.has(id))) return null;
  return [...new Set([...expected.map((id) => byChunk.get(id)!), ...chat.citations.map((citation) => citation.document_id)])];
}
