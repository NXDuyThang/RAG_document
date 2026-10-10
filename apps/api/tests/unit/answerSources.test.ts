import { answerDocumentIds } from "../../src/domain/rag/answerSources";
import type { ChatRecordInput } from "../../src/domain/rag/types";
import type { SearchRepository } from "../../src/domain/search/types";

const chat = { status: "COMPLETED", retrieved_chunk_ids: ["c1", "c2"], citations: [{ chunk_id: "c1", document_id: "d1" }] } as ChatRecordInput;

test("recovers uncited context sources in legacy history without exposing chunk text", async () => {
  const lookup = jest.fn(async () => [{ chunk_id: "c2", document_id: "d2" }]);
  const result = await answerDocumentIds(chat, { findChunkDocumentIds: lookup } as unknown as SearchRepository);
  expect(result).toEqual(["d1", "d2"]);
  expect(lookup).toHaveBeenCalledWith(["c2"]);
});

test("fails closed when a legacy source cannot be resolved or has been deleted", async () => {
  expect(await answerDocumentIds(chat, {} as SearchRepository)).toBeNull();
  expect(await answerDocumentIds(chat, { findChunkDocumentIds: async () => [] } as unknown as SearchRepository)).toBeNull();
});

test("uses complete stored provenance for new records and avoids legacy lookups", async () => {
  const lookup = jest.fn();
  expect(await answerDocumentIds({ ...chat, answer_document_ids: ["d1", "d2", "d1"] }, { findChunkDocumentIds: lookup } as unknown as SearchRepository)).toEqual(["d1", "d2"]);
  expect(lookup).not.toHaveBeenCalled();
});
