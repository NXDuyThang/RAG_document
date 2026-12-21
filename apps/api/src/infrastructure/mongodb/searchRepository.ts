import { Collection, Db, ObjectId, type Document, type Filter } from "mongodb";
import type { UserRecord } from "../../domain/auth/types";
import { DocumentAccessService } from "../../domain/access/DocumentAccessService";
import type { AuthorizedDocumentFilters, SearchCandidate, SearchDocument, SearchRepository } from "../../domain/search/types";
import { countLiteralOccurrences, identifierTerms, keywordTextQuery } from "../../domain/search/queryTerms";
import type { ChunkContentType } from "../../domain/processing/types";
import { buildMongoReadableDocumentFilter, type MongoAccessDocument } from "./documentAccessFilters";

interface SearchDocumentDb extends MongoAccessDocument {
  file_revision?: number; file_updated_at?: Date; chunk_count?: number;
  document_code?: string;
  title: string;
  description?: string;
  version?: string;
  category_id: ObjectId;
  created_by?: ObjectId;
  file_type: "PDF" | "DOCX" | "DOC" | "XLS" | "XLSX" | "TXT" | "MD";
}

interface SearchChunkDb {
  _id: ObjectId;
  document_id: ObjectId;
  chunk_index: number;
  content: string;
  page_from?: number;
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
  embedding: number[];
  embedding_model: string;
}

export class MongoSearchRepository implements SearchRepository {
  private readonly documents: Collection<SearchDocumentDb>;
  private readonly chunks: Collection<SearchChunkDb>;

  constructor(db: Db, private readonly vectorIndex: string, private readonly access = new DocumentAccessService()) {
    this.documents = db.collection<SearchDocumentDb>("documents");
    this.chunks = db.collection<SearchChunkDb>("document_chunks");
  }

  async ensureIndexes(): Promise<void> {
    await this.documents.createIndex({ document_code: "text", title: "text", description: "text" }, { name: "documents_search_text", default_language: "none", weights: { title: 10, document_code: 8, description: 3 } });
    await this.chunks.createIndex({ content: "text" }, { name: "chunks_content_text", default_language: "none" });
  }

  async findAuthorizedDocuments(user: UserRecord, filters: AuthorizedDocumentFilters): Promise<SearchDocument[]> {
    const query: Filter<SearchDocumentDb> = {
      ...buildMongoReadableDocumentFilter(this.access, user, "CONSUME"),
      status: "READY",
      deleted_at: { $exists: false },
    } as Filter<SearchDocumentDb>;
    if (filters.department_id) query.department_id = new ObjectId(filters.department_id);
    if (filters.category_id) query.category_id = new ObjectId(filters.category_id);
    if (filters.file_type) query.file_type = filters.file_type;
    if (filters.file_types) query.file_type = { $in: filters.file_types };
    if (filters.document_ids) query._id = { $in: filters.document_ids.map((id) => new ObjectId(id)) };
    const documents = await this.documents.find(query, { projection: { document_code: 1, title: 1, description: 1, version: 1, file_revision: 1, file_updated_at: 1, chunk_count: 1, category_id: 1, department_id: 1, created_by: 1, file_type: 1 } }).sort({ _id: 1 }).toArray();
    return documents.map((document) => ({ id: document._id.toHexString(), document_code: document.document_code, title: document.title, description: document.description, version: document.version, ...(document.chunk_count !== undefined ? { chunk_count: document.chunk_count } : {}), ...(document.file_revision !== undefined ? { file_revision: document.file_revision } : {}), ...(document.file_updated_at ? { file_updated_at: document.file_updated_at } : {}), category_id: document.category_id?.toHexString(), department_id: document.department_id?.toHexString(), created_by: document.created_by?.toHexString(), file_type: document.file_type }));
  }

  async keywordCandidates(query: string, documentIds: string[], limit: number): Promise<SearchCandidate[]> {
    const ids = documentIds.map((id) => new ObjectId(id));
    const safeQuery = keywordTextQuery(query);
    if (!safeQuery) return [];
    const periods = query.toLowerCase().match(/\b\d+\s+(?:ngày|ngay|tuần|tháng|giờ)(?!\p{L})/gu);
    const condition = periods?.length === 1
      ? "(?:Trường hợp|Điều kiện):[^\\r\\n]{0,80}(?<![0-9])" + escapeRegex(periods[0]!) + "(?![\\p{L}0-9])"
      : "";
    const identifierPattern = [...identifierTerms(query).map(escapeRegex), condition].filter(Boolean).join("|");
    const projection = { document_id: 1, chunk_index: 1, content: 1, page_from: 1, source_location: 1, heading_path: 1, section_number: 1, section_title: 1, element_ids: 1, table_id: 1, source_row_ids: 1, content_type: 1, source_type: 1, sheet_name: 1, range: 1, row_from: 1, row_to: 1, column_from: 1, column_to: 1, token_count: 1, word_count: 1, document_version: 1, content_revision: 1 } as const;
    const [metadata, chunks, literalChunks] = await Promise.all([
      this.documents.find(
        { _id: { $in: ids }, $text: { $search: safeQuery } },
        { projection: { title: 1, description: 1, score: { $meta: "textScore" } } },
      ).sort({ score: { $meta: "textScore" }, _id: 1 }).limit(limit).toArray(),
      this.chunks.find(
        { document_id: { $in: ids }, $text: { $search: safeQuery } },
        { projection: { ...projection, score: { $meta: "textScore" } } },
      ).sort({ score: { $meta: "textScore" }, _id: 1 }).limit(limit).toArray(),
      identifierPattern
        ? this.chunks.find({ document_id: { $in: ids }, content: { $regex: identifierPattern, $options: "i" } }, { projection }).sort({ document_id: 1, chunk_index: 1 }).limit(limit).toArray()
        : Promise.resolve([]),
    ]);
    const candidates: SearchCandidate[] = [
      ...metadata.map((document) => ({ key: `metadata:${document._id.toHexString()}`, match_type: "METADATA" as const, document_id: document._id.toHexString(), content: document.description || document.title, raw_score: Number((document as Document).score ?? 0) })),
      ...chunks.map((chunk) => this.chunkCandidate(chunk, Number((chunk as Document).score ?? 0), countLiteralOccurrences(chunk.content, query))),
      ...literalChunks.map((chunk) => { const occurrences = countLiteralOccurrences(chunk.content, query); return this.chunkCandidate(chunk, condition && new RegExp(condition, "iu").test(chunk.content) ? Math.max(1, ...chunks.map(row => Number((row as Document).score ?? 0))) + 1 : Math.max(1, occurrences), occurrences); }),
    ];
    const unique = new Map<string, SearchCandidate>();
    for (const candidate of candidates) {
      const existing = unique.get(candidate.key);
      if (!existing || candidate.raw_score > existing.raw_score) unique.set(candidate.key, candidate);
      else if (existing) existing.occurrence_count = Math.max(existing.occurrence_count ?? 0, candidate.occurrence_count ?? 0);
    }
    return [...unique.values()].sort((left, right) => right.raw_score - left.raw_score || (right.occurrence_count ?? 0) - (left.occurrence_count ?? 0) || left.key.localeCompare(right.key)).slice(0, limit);
  }

  async vectorCandidates(vector: readonly number[], documentIds: string[], limit: number, embeddingModel: string): Promise<SearchCandidate[]> {
    const pipeline: Document[] = [
      { $vectorSearch: { index: this.vectorIndex, path: "embedding", queryVector: [...vector], numCandidates: limit, limit, filter: { document_id: { $in: documentIds.map((id) => new ObjectId(id)) } } } },
      { $match: { embedding_model: embeddingModel } },
      { $project: { document_id: 1, chunk_index: 1, content: 1, page_from: 1, source_location: 1, heading_path: 1, section_number: 1, section_title: 1, element_ids: 1, table_id: 1, source_row_ids: 1, content_type: 1, source_type: 1, sheet_name: 1, range: 1, row_from: 1, row_to: 1, column_from: 1, column_to: 1, token_count: 1, word_count: 1, document_version: 1, content_revision: 1, score: { $meta: "vectorSearchScore" } } },
    ];
    const chunks = await this.chunks.aggregate<SearchChunkDb & { score: number }>(pipeline).toArray();
    return chunks.map((chunk) => this.chunkCandidate(chunk, chunk.score));
  }

  async readDocumentChunks(documentId: string, offset: number, limit: number): Promise<SearchCandidate[]> {
    const chunks = await this.chunks.find({ document_id: new ObjectId(documentId) }).sort({ chunk_index: 1, _id: 1 }).skip(offset).limit(limit).toArray();
    return chunks.map((chunk) => this.chunkCandidate(chunk, 1));
  }

  async countIdentifierOccurrences(query: string, documentIds: string[]): Promise<number> {
    const pattern = identifierTerms(query).map(escapeRegex).join("|");
    if (!pattern || documentIds.length === 0) return 0;
    const chunks = await this.chunks.find({ document_id: { $in: documentIds.map((id) => new ObjectId(id)) }, content: { $regex: pattern, $options: "i" } }, { projection: { content: 1 } }).toArray();
    return chunks.reduce((total, chunk) => total + countLiteralOccurrences(chunk.content, query), 0);
  }

  async findChunkDocumentIds(chunkIds: string[]): Promise<{ chunk_id: string; document_id: string }[]> {
    if (!chunkIds.length) return [];
    // Internal provenance lookup only: never read or return chunk text here.
    const chunks = await this.chunks.find({ _id: { $in: chunkIds.map((id) => new ObjectId(id)) } }, { projection: { document_id: 1 } }).toArray();
    return chunks.map((chunk) => ({ chunk_id: chunk._id.toHexString(), document_id: chunk.document_id.toHexString() }));
  }

  private chunkCandidate(chunk: SearchChunkDb, rawScore: number, occurrenceCount?: number): SearchCandidate {
    return { key: chunk._id.toHexString(), match_type: "CHUNK", chunk_index: chunk.chunk_index, document_id: chunk.document_id.toHexString(), content: chunk.content, page_number: chunk.page_from, source_location: chunk.source_location, heading_path: chunk.heading_path, section_number: chunk.section_number, section_title: chunk.section_title, element_ids: chunk.element_ids, table_id: chunk.table_id, source_row_ids: chunk.source_row_ids, content_type: chunk.content_type, source_type: chunk.source_type, sheet_name: chunk.sheet_name, range: chunk.range, row_from: chunk.row_from, row_to: chunk.row_to, column_from: chunk.column_from, column_to: chunk.column_to, token_count: chunk.token_count, word_count: chunk.word_count, document_version: chunk.document_version, content_revision: chunk.content_revision, occurrence_count: occurrenceCount, raw_score: rawScore };
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
