import type { FileType } from "@document-rag/contracts";
import type { UserRecord } from "../auth/types";
import type { ChunkContentType } from "../processing/types";

export type SearchMode = "KEYWORD" | "SEMANTIC" | "HYBRID";

export interface SearchInput {
  query: string;
  mode: SearchMode;
  department_id?: string;
  category_id?: string;
  file_type?: FileType;
  file_types?: FileType[];
  page: number;
  limit: number;
}

export interface AuthorizedDocumentFilters {
  department_id?: string;
  category_id?: string;
  file_type?: FileType;
  file_types?: FileType[];
  document_ids?: string[];
}

export interface SearchDocument {
  id: string;
  file_revision?: number;
  file_updated_at?: Date;
  chunk_count?: number;
  document_code?: string;
  title: string;
  description?: string;
  version?: string;
  category_id?: string;
  department_id?: string;
  created_by?: string;
  file_type?: FileType;
}

export interface SearchCandidate {
  key: string;
  match_type: "CHUNK" | "METADATA";
  chunk_index?: number;
  document_id: string;
  content: string;
  page_number?: number;
  source_location?: string;
  heading_path?: string[];
  section_number?: string;
  section_title?: string;
  element_ids?: string[];
  table_id?: string;
  source_row_ids?: string[];
  content_type?: ChunkContentType;
  source_type?: "document" | "spreadsheet";
  sheet_name?: string;
  range?: string;
  row_from?: number;
  row_to?: number;
  column_from?: number;
  column_to?: number;
  token_count?: number;
  word_count?: number;
  document_version?: string | null;
  content_revision?: number;
  occurrence_count?: number;
  raw_score: number;
}

export interface SearchResult {
  match_type: "CHUNK" | "METADATA";
  chunk_id: string | null;
  chunk_index: number | null;
  document_id: string;
  document_code: string | null;
  title: string;
  version: string | null;
  page_number: number | null;
  source_location: string | null;
  heading_path: string[];
  section_number: string | null;
  section_title: string | null;
  element_ids: string[];
  table_id: string | null;
  source_row_ids: string[];
  content_type: ChunkContentType | null;
  source_type: "document" | "spreadsheet" | null;
  sheet_name: string | null;
  range: string | null;
  row_from: number | null;
  row_to: number | null;
  column_from: number | null;
  column_to: number | null;
  token_count: number | null;
  word_count: number | null;
  document_version: string | null;
  content_revision: number | null;
  occurrence_count: number;
  excerpt: string;
  score: number;
}

export interface SearchRepository {
  ensureIndexes(): Promise<void>;
  findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]>;
  keywordCandidates(query: string, documentIds: string[], limit: number): Promise<SearchCandidate[]>;
  vectorCandidates(vector: readonly number[], documentIds: string[], limit: number, embeddingModel: string): Promise<SearchCandidate[]>;
  countIdentifierOccurrences(query: string, documentIds: string[]): Promise<number>;
  findChunkDocumentIds?(chunkIds: string[]): Promise<{ chunk_id: string; document_id: string }[]>;
  readDocumentChunks?(documentId: string, offset: number, limit: number): Promise<SearchCandidate[]>;
}
