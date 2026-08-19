import type { DocumentRecord } from "../documents/types";

export interface ExtractedBlock { content: string; page_from?: number; page_to?: number; source_location?: string; heading_path?: string[] }
export interface ExtractedDocument { raw_text: string; blocks: ExtractedBlock[] }
export interface ChunkRecord extends ExtractedBlock { document_id: string; chunk_index: number; content_hash: string; embedding: number[]; embedding_model: string; processing_attempt: number; created_at: Date }
export interface ProcessingClaim { document: DocumentRecord; lease_id: string; attempt: number }
export interface ProcessingRepository {
  ensureIndexes(): Promise<void>;
  claim(documentId: string, leaseId: string, leaseExpiresAt: Date): Promise<ProcessingClaim | null>;
  saveExtraction(claim: ProcessingClaim, rawText: string, rawChecksum: string): Promise<void>;
  replaceChunks(claim: ProcessingClaim, chunks: ChunkRecord[]): Promise<void>;
  complete(claim: ProcessingClaim, chunkCount: number, embeddingModel: string, processingFingerprint: string): Promise<boolean>;
  fail(claim: ProcessingClaim, error: { code: string; message: string }): Promise<boolean>;
  markStale(now: Date): Promise<number>;
  listPendingIds(): Promise<string[]>;
  getRawText(documentId: string): Promise<string | null>;
}

export interface TextExtractor { extract(document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> }
