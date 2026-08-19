import type { DocumentRecord } from "../documents/types";

export interface StructuredElement {
  id: string;
  type: "heading" | "paragraph" | "table" | "list" | "image";
  order: number;
  text?: string;
  bbox?: [number, number, number, number];
  rows?: string[][];
}

export interface StructuredPage {
  pageNumber: number;
  width: number;
  height: number;
  elements: StructuredElement[];
}

export interface StructuredDocument {
  documentId: string;
  type: "structured_document";
  parserVersion: string;
  pages: StructuredPage[];
}

export interface ExtractedBlock { content: string; page_from?: number; page_to?: number; source_location?: string; heading_path?: string[]; elementIds?: string[]; elementType?: string }
export interface ExtractedDocument { raw_text: string; blocks: ExtractedBlock[]; structured_document?: StructuredDocument }
export interface ChunkRecord extends ExtractedBlock { document_id: string; chunk_index: number; content_hash: string; embedding: number[]; embedding_model: string; processing_attempt: number; created_at: Date }
export interface ProcessingClaim { document: DocumentRecord; lease_id: string; attempt: number }
export interface ProcessingRepository {
  ensureIndexes(): Promise<void>;
  claim(documentId: string, leaseId: string, leaseExpiresAt: Date): Promise<ProcessingClaim | null>;
  saveExtraction(claim: ProcessingClaim, rawText: string, rawChecksum: string, structuredDocument?: StructuredDocument): Promise<void>;
  replaceChunks(claim: ProcessingClaim, chunks: ChunkRecord[]): Promise<void>;
  complete(claim: ProcessingClaim, chunkCount: number, embeddingModel: string, processingFingerprint: string): Promise<boolean>;
  fail(claim: ProcessingClaim, error: { code: string; message: string }): Promise<boolean>;
  markStale(now: Date): Promise<number>;
  listPendingIds(): Promise<string[]>;
  getRawText(documentId: string): Promise<string | null>;
  getStructuredDocument(documentId: string): Promise<StructuredDocument | null>;
}

export interface TextExtractor { extract(document: DocumentRecord, content: Buffer): Promise<ExtractedDocument> }
