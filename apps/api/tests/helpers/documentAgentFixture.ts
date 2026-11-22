import { ReadOnlyDocumentAgent, type DocumentAgentConfig } from "../../src/domain/rag/ReadOnlyDocumentAgent";
import { DocumentAccessService, type DocumentAccessRecord } from "../../src/domain/access/DocumentAccessService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { SearchCandidate, SearchDocument, SearchRepository, AuthorizedDocumentFilters } from "../../src/domain/search/types";
import type { DocumentRelationRecord, RelationRepository } from "../../src/domain/relations/types";
import type { LlmRequest, LlmToolMessage, LlmToolRequest } from "../../src/infrastructure/ollama/LlmProvider";
import type { ChatRecordInput, ChatRepository } from "../../src/domain/rag/types";
import { InMemoryUsers } from "./inMemoryAuth";
import { InMemoryMasterData } from "./inMemoryMasterData";

export const agentDocA = "64c000000000000000000001";
export const agentDocB = "64c000000000000000000002";
export const agentSecretDoc = "64c000000000000000000003";
export const agentPendingDoc = "64c000000000000000000004";
export const toolMessage = (...calls: Array<[string, Record<string, unknown>]>): LlmToolMessage => ({ role: "assistant", content: "", tool_calls: calls.map(([name, args]) => ({ function: { name, arguments: args } })) });
export const stopMessage: LlmToolMessage = { role: "assistant", content: "Đã đủ bằng chứng." };
export const agentConfig: DocumentAgentConfig = { maxSteps: 6, maxToolCalls: 8, timeoutMs: 5000, maxToolResultChars: 6000, maxEvidence: 12, maxContextChars: 24000, maxAnswerChars: 4000, llmTimeoutMs: 1000, topK: 6, keywordCandidates: 10, vectorCandidates: 10, rrfK: 60, dimensions: 10, embeddingModel: "local-embed", minVectorScore: 0.5 };
export type AgentDocument = SearchDocument & DocumentAccessRecord;
export class AgentSearchRepository implements SearchRepository {
  readonly scopes: string[][] = [];
  readonly reads: string[] = [];
  leakCandidates = false;
  documents: AgentDocument[] = [
    { id: agentDocA, title: "Quy trình nghỉ phép A", document_code: "NP.01", version: "1", department_id: "64b000000000000000000001", access_level: "PUBLIC", allowed_user_ids: [], allowed_department_ids: [], status: "READY" },
    { id: agentDocB, title: "Quy trình nghỉ phép B", document_code: "NP.02", version: "2", department_id: "64b000000000000000000001", access_level: "PUBLIC", allowed_user_ids: [], allowed_department_ids: [], status: "READY" },
    { id: agentSecretDoc, title: "TÊN BÍ MẬT", department_id: "64b000000000000000000002", access_level: "RESTRICTED", allowed_user_ids: [], allowed_department_ids: [], status: "READY" },
    { id: agentPendingDoc, title: "CHƯA XỬ LÝ", department_id: "64b000000000000000000001", access_level: "PUBLIC", allowed_user_ids: [], allowed_department_ids: [], status: "PENDING" },
  ];
  chunks: SearchCandidate[] = this.documents.map((d, i) => ({ key: `64e00000000000000000000${i + 1}`, document_id: d.id, match_type: "CHUNK", chunk_index: 0, content: i === 0 ? "Nghỉ phép 12 ngày mỗi năm." : i === 1 ? "Nghỉ phép 14 ngày mỗi năm." : "NỘI DUNG BÍ MẬT", raw_score: 0.9, source_location: "page:1", page_number: 1 }));
  async ensureIndexes() {}
  async findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> {
    return this.documents.filter((d) => d.status === "READY" && new DocumentAccessService().canReadDocument(user, d) && (!filters.document_ids || filters.document_ids.includes(d.id)) && (!filters.department_id || filters.department_id === d.department_id) && (!filters.category_id || filters.category_id === d.category_id));
  }
  async keywordCandidates(_query: string, ids: string[]) { this.scopes.push([...ids]); return this.chunks.filter((c) => this.leakCandidates || ids.includes(c.document_id)); }
  async vectorCandidates(_query: readonly number[], ids: string[]) { this.scopes.push([...ids]); return this.chunks.filter((c) => this.leakCandidates || ids.includes(c.document_id)); }
  async readDocumentChunks(id: string, offset: number, limit: number) { this.reads.push(id); return this.chunks.filter((c) => this.leakCandidates || c.document_id === id).slice(offset, offset + limit); }
  async countIdentifierOccurrences() { return 0; }
}
export class AgentChats implements ChatRepository {
  records: ChatRecordInput[] = [];
  async ensureIndexes() {}
  async create(input: ChatRecordInput) { this.records.push(input); return { id: `64f00000000000000000000${this.records.length}` }; }
}

export function documentAgentFixture(sequence: LlmToolMessage[] = [toolMessage(["read_document", { document_id: agentDocA }]), stopMessage], overrides: Partial<DocumentAgentConfig> = {}) {
  const now = new Date();
  const actor: UserRecord = { id: "64a000000000000000000001", username: "reader", display_name: "Reader", password_hash: "unused", role: "USER", status: "ACTIVE", token_version: 0, department_id: "64b000000000000000000001", created_at: now, updated_at: now };
  const users = new InMemoryUsers([actor]);
  const masterData = new InMemoryMasterData();
  const search = new AgentSearchRepository();
  const records: DocumentRelationRecord[] = [
    { id: "64d000000000000000000001", source_document_id: agentDocB, target_document_id: agentDocA, target_url: null, relation_type: "REPLACES", note: null, created_by: actor.id, created_at: now },
    { id: "64d000000000000000000002", source_document_id: agentDocA, target_document_id: agentSecretDoc, target_url: null, relation_type: "REFERENCES", note: "GHI CHÚ BÍ MẬT", created_by: actor.id, created_at: now },
    { id: "64d000000000000000000003", source_document_id: agentDocA, target_document_id: null, target_url: "http://private.example/secret", relation_type: "ATTACHMENT", note: null, created_by: actor.id, created_at: now },
  ];
  const relations: RelationRepository = { ensureIndexes: async () => undefined, findOutgoing: async (id: string) => records.filter((r) => r.source_document_id === id), findIncoming: async (id: string) => records.filter((r) => r.target_document_id === id), findRelated: async () => [], findById: async (id: string) => records.find((r) => r.id === id) ?? null, create: jest.fn(), delete: jest.fn(), exists: jest.fn() } as RelationRepository;
  const embeddings = { embedBatch: jest.fn(async () => [Array(10).fill(0.01) as number[]]) };
  const pending = [...sequence];
  const llm = {
    callTools: jest.fn(async (_request: LlmToolRequest) => pending.shift() ?? stopMessage),
    complete: jest.fn(async (request: LlmRequest) => {
      const evidence = (JSON.parse(request.userPrompt) as { EVIDENCE: Array<{ citation_key: string }> }).EVIDENCE;
      return JSON.stringify({ status: "COMPLETED", answer: "Kết quả từ các nguồn đã đọc.", citation_keys: evidence.map((e) => e.citation_key) });
    }),
  };
  const config = { ...agentConfig, ...overrides };
  const agent = new ReadOnlyDocumentAgent(search, embeddings, llm, config, relations, { masterData, users }, users);
  return { actor, users, masterData, search, records, relations, embeddings, llm, config, agent, chats: new AgentChats() };
}
