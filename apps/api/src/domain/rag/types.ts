export interface RagFilters {
  department_id?: string;
  category_id?: string;
  document_ids?: string[];
}

export interface RagInput {
  question: string;
  session_id?: string;
  context_chat_id?: string;
  filters?: RagFilters;
}

export interface RagCitation {
  document_id: string;
  document_code?: string;
  document_title: string;
  version?: string;
  page_number?: number;
  source_location?: string;
  chunk_id: string | null;
  source_kind?: "CHUNK" | "METADATA" | "RELATION";
  relation_id?: string;
  related_document_id?: string;
  excerpt: string;
}

export type ChatStatus = "COMPLETED" | "CATALOG" | "CONVERSATION" | "NO_CONTEXT" | "FAILED";

export interface ConversationContext {
  summary_task?: { format: "prose" | "table"; document_ids: string[] };
  pending_action?: { kind: "document_summary" | "semantic_request"; format: "prose" | "table"; source_count?: number };
  filters?: RagFilters;
  document_ids?: string[];
  listed_document_ids?: string[];
  shared_only?: boolean;
  query: string;
}

export interface ChatRecordInput {
  conversation_context?: ConversationContext;
  session_id: string;
  user_id: string;
  question: string;
  answer?: string;
  status: ChatStatus;
  retrieved_chunk_ids: string[];
  citations: RagCitation[];
  answer_document_ids?: string[];
  retrieval_config: {
    keyword_candidate_k: number;
    vector_candidate_k: number;
    rrf_k: number;
    top_k: number;
    min_vector_score: number;
    search_mode: "HYBRID";
  };
  source_read_at?: Date;
  llm_provider?: "ollama" | "gemini" | "openai";
  llm_model?: string;
  latency_ms: number;
  error_code?: string;
  created_at: Date;
}

export interface ChatRepository {
  ensureIndexes(): Promise<void>;
  create(input: ChatRecordInput): Promise<{ id: string }>;
  findLatestBySession?(userId: string, sessionId: string): Promise<ChatRecordInput | null>;
  findLatestTurnBySession?(userId: string, sessionId: string): Promise<(ChatRecordInput & { expires_at?: Date }) | null>;
  findById?(id: string): Promise<(ChatRecordInput & { expires_at?: Date }) | null>;
  findRecentBySession?(userId: string, sessionId: string, limit: number): Promise<Array<ChatRecordInput & { expires_at?: Date }>>;
}

export interface RagResult {
  chat_id: string;
  session_id: string;
  status: "COMPLETED" | "CATALOG" | "CONVERSATION" | "NO_CONTEXT";
  answer: string;
  citations: RagCitation[];
  documents?: { document_id: string; document_title: string; document_code?: string; version?: string }[];
  total_documents?: number;
  latency_ms: number;
}
