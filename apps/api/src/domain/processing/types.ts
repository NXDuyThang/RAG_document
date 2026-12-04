import type { DocumentRecord } from "../documents/types";
import type { ChunkContentType as ContractChunkContentType, StructuredDocumentDto, StructuredElementDto, StructuredPageDto } from "@document-rag/contracts";

export type StructuredElement = StructuredElementDto;
export type StructuredPage = StructuredPageDto;
export type StructuredDocument = StructuredDocumentDto;
export type ChunkContentType = ContractChunkContentType;

export interface ExtractedBlock { content: string; page_from?: number; page_to?: number; source_location?: string; heading_path?: string[]; section_number?: string; section_title?: string; element_ids?: string[]; content_type?: ChunkContentType; source_type?: "document" | "spreadsheet"; sheet_name?: string; range?: string; row_from?: number; row_to?: number; column_from?: number; column_to?: number; table_id?: string; source_row_ids?: string[] }
export interface ExtractedDocument {
  raw_text: string;
  blocks: ExtractedBlock[];
  structured_document: StructuredDocument;
  ocrIssues?: { failedImages: number; skippedImages: number; errorCodes: string[] };
}
export class ProcessingError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
export interface ChunkRecord extends ExtractedBlock { document_id: string; chunk_index: number; content_hash: string; token_count: number; word_count: number; document_version: string | null; content_revision: number; embedding: number[]; embedding_model: string; embedding_fingerprint?: string; processing_attempt: number; created_at: Date }
export interface ProcessingClaim { document: DocumentRecord; lease_id: string; attempt: number }
export type AiSummaryResult =
  | { status: "READY"; text: string; model: string; contentRevision: number; updatedAt: Date }
  | { status: "FAILED"; error: { code: string; message: string }; updatedAt: Date }
  | { status: "DISABLED" | "PENDING"; updatedAt: Date };
export interface SummaryClaim { document: DocumentRecord; leaseId: string }
export interface SummaryRepository {
  claimSummary(documentId: string, leaseId: string, expiresAt: Date, maxAttempts: number): Promise<SummaryClaim | null>;
  renewSummaryLease(claim: SummaryClaim, expiresAt: Date): Promise<boolean>;
  completeSummary(claim: SummaryClaim, summary: AiSummaryResult): Promise<boolean>;
  listPendingSummaryIds(): Promise<string[]>;
  failExhaustedSummaries(maxAttempts: number): Promise<void>;
  getStructuredDocument(documentId: string): Promise<StructuredDocument | null>;
}
export interface ProcessingRepository {
  ensureIndexes(): Promise<void>;
  claim(documentId: string, leaseId: string, leaseExpiresAt: Date): Promise<ProcessingClaim | null>;
  renewLease?(claim: ProcessingClaim, expiresAt: Date, progress: import("@document-rag/contracts").ProcessingProgressDto): Promise<boolean>;
  getCheckpointChunks?(claim: ProcessingClaim, model: string): Promise<ChunkRecord[]>;
  saveChunkBatch?(claim: ProcessingClaim, chunks: ChunkRecord[]): Promise<void>;
  finishChunkBatches?(claim: ProcessingClaim, chunkCount: number): Promise<void>;
  saveExtraction(claim: ProcessingClaim, rawText: string, rawChecksum: string, structuredDocument: StructuredDocument, contentHash: string, rawStructuredDocument?: StructuredDocument): Promise<void>;
  saveNormalizedContent(claim: ProcessingClaim, structuredDocument: StructuredDocument, contentHash: string): Promise<void>;
  replaceChunks(claim: ProcessingClaim, chunks: ChunkRecord[]): Promise<void>;
  complete(claim: ProcessingClaim, chunkCount: number, embeddingModel: string, processingFingerprint: string, contentRevision: number, summary: AiSummaryResult): Promise<boolean>;
  fail(claim: ProcessingClaim, error: { code: string; message: string }): Promise<boolean>;
  markStale(now: Date, maxRecoveries?: number): Promise<number>;
  listPendingIds(): Promise<string[]>;
  queueMissingSummaries?(): Promise<string[]>;
  getRawText(documentId: string): Promise<string | null>;
  getStructuredDocument(documentId: string): Promise<StructuredDocument | null>;
  requestContentReindex(documentId: string): Promise<"REQUESTED" | "NOT_FOUND" | "CONFLICT">;
  requestOriginalReprocess?(documentId: string): Promise<"REQUESTED" | "NOT_FOUND" | "CONFLICT">;
  updateStructuredDocument(documentId: string, expectedRevision: number, structuredDocument: StructuredDocument): Promise<"UPDATED" | "NOT_FOUND" | "CONFLICT">;
}

export type ExtractionProgress = (completedUnits: number, totalUnits?: number) => Promise<void>;
export interface TextExtractor { extract(document: DocumentRecord, content: Buffer, onProgress?: ExtractionProgress): Promise<ExtractedDocument> }
