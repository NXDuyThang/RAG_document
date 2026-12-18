import { resolveSourceReply, sourceReplyLabels } from "../../src/domain/rag/sourceClarification";
import type { ChatRecordInput } from "../../src/domain/rag/types";
import type { UserRecord } from "../../src/domain/auth/types";
import type { SearchRepository } from "../../src/domain/search/types";

const user = { id: "user", status: "ACTIVE", role: "USER" } as UserRecord;
const previous: ChatRecordInput = {
  user_id: user.id, session_id: "session", question: "Tóm tắt ba tài liệu A, B, C", status: "NO_CONTEXT", answer: "Không rõ tên nguồn",
  retrieved_chunk_ids: [], citations: [], latency_ms: 0, created_at: new Date(),
  retrieval_config: { keyword_candidate_k: 10, vector_candidate_k: 10, rrf_k: 60, top_k: 3, min_vector_score: 0.5, search_mode: "HYBRID" },
  conversation_context: { query: "Tóm tắt ba tài liệu A, B, C", pending_action: { kind: "document_summary", format: "table", source_count: 3 } },
};
const repository = { findAuthorizedDocuments: jest.fn(async () => ["NLDSD", "ND367", "TCTTB"].map(document_code => ({ id: document_code, title: document_code, document_code }))) } as unknown as SearchRepository;

test("parses source slots but leaves explicit new requests alone", () => {
  expect(sourceReplyLabels("NLDSD, ND367, TCTTB")).toEqual(["nldsd", "nd367", "tcttb"]);
  expect(sourceReplyLabels("mã tài liệu: NLDSD; ND367; TCTTB")).toEqual(["nldsd", "nd367", "tcttb"]);
  expect(sourceReplyLabels("Marketing")).toEqual(["marketing"]);
  expect(sourceReplyLabels("Vì sao bầu trời xanh?")).toBeUndefined();
  expect(sourceReplyLabels("Tóm tắt tài liệu mới")).toBeUndefined();
});

test("resumes the typed task without copying failed answer content", async () => {
  const result = await resolveSourceReply({ question: "NLDSD, ND367, TCTTB", session_id: "session" }, ["nldsd", "nd367", "tcttb"], previous, user, repository);
  expect(result?.question).toBe("Lập bảng tóm tắt 3 tài liệu nldsd, nd367, tcttb");
  expect(JSON.stringify(result)).not.toContain(previous.answer);
});

test.each([
  { ...previous, user_id: "other" }, { ...previous, session_id: "other" },
  { ...previous, expires_at: new Date(0) }, { ...previous, status: "FAILED" as const },
])("does not resume an invalid pending owner/session/lifetime/status %#", async (row) => {
  const result = await resolveSourceReply({ question: "NLDSD", session_id: "session" }, ["nldsd"], row, user, repository);
  expect(result?.clarification).toBeTruthy();
  expect(result?.question).toBe("NLDSD");
});

test("recovers the operation for a legacy refusal with no pending_action", async () => {
  const row = { ...previous, question: "Tóm tắt 3 tài liệu A, B, C", conversation_context: undefined };
  const result = await resolveSourceReply({ question: "NLDSD, ND367, TCTTB", session_id: "session" }, ["nldsd", "nd367", "tcttb"], row, user, repository);
  expect(result?.question).toBe("Tóm tắt 3 tài liệu nldsd, nd367, tcttb");
});
