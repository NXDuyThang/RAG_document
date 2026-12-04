import { hasStaleFileSources, sameDocumentSource } from "../../src/domain/rag/sourceVersions";
import type { ChatRecordInput } from "../../src/domain/rag/types";
const document = { id: "document", title: "Demo" };
const chat = { answer_document_ids: [document.id], citations: [], created_at: new Date("2026-01-02") } as unknown as ChatRecordInput;
test("old records remain compatible until their original file changes", () => {
  expect(sameDocumentSource(document, { ...document, file_revision: 0 })).toBe(true);
  expect(sameDocumentSource(document, { ...document, file_revision: 1 })).toBe(false);
  expect(sameDocumentSource(document, undefined)).toBe(false);
  expect(hasStaleFileSources(chat, [document])).toBe(false);
});
test("a newer original invalidates old answers, including uncited source provenance", () => {
  expect(hasStaleFileSources(chat, [{ ...document, file_updated_at: new Date("2026-01-03") }])).toBe(true);
  expect(hasStaleFileSources(chat, [{ ...document, file_updated_at: new Date("2026-01-01") }])).toBe(false);
  expect(hasStaleFileSources(chat, [{ ...document, id: "unrelated", file_updated_at: new Date("2026-01-03") }])).toBe(false);
});
test("pending summary and list context cannot retain a replaced original", () => {
  const row = { ...chat, answer_document_ids: [], conversation_context: { query: "List", listed_document_ids: [document.id] } };
  expect(hasStaleFileSources(row, [{ ...document, file_updated_at: new Date("2026-01-03") }])).toBe(true);
});
test("a failed turn completed after replacement is still tied to when source reading started", () => {
  const row = { ...chat, source_read_at: new Date("2026-01-02"), created_at: new Date("2026-01-04") };
  expect(hasStaleFileSources(row, [{ ...document, file_updated_at: new Date("2026-01-03") }])).toBe(true);
});
