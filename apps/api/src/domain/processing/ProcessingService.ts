import crypto from "crypto";
import type { EmbeddingProvider } from "../../infrastructure/ollama/EmbeddingProvider";
import type { StorageProvider } from "../../infrastructure/storage/StorageProvider";
import { chunkBlocks } from "./Chunker";
import type { ProcessingRepository, TextExtractor } from "./types";
import { ProcessingMetrics } from "./ProcessingMetrics";
import { SemanticConverter } from "./SemanticConverter";
import { ReferenceExtractor } from "../relations/ReferenceExtractor";
import type { RelationRepository } from "../relations/types";
import type { DocumentRepository } from "../documents/types";

export class ProcessingService {
  private semanticConverter = new SemanticConverter();
  private referenceExtractor = new ReferenceExtractor();

  constructor(private readonly repository: ProcessingRepository, private readonly storage: StorageProvider, private readonly extractor: TextExtractor, private readonly embeddings: EmbeddingProvider, private readonly config: { chunkSize: number; overlap: number; dimensions: number; model: string; leaseMs: number }, private readonly metrics = new ProcessingMetrics(), private readonly log: (event: Record<string, unknown>) => void = () => undefined, private readonly relationRepo?: RelationRepository, private readonly documentRepo?: DocumentRepository) {}
  async process(documentId: string): Promise<void> {
    const leaseId = crypto.randomUUID();
    const claim = await this.repository.claim(documentId, leaseId, new Date(Date.now() + this.config.leaseMs));
    if (!claim) return;
    const startedAt = Date.now();
    try {
      const content = await this.storage.read(claim.document.storage_key);
      const checksum = crypto.createHash("sha256").update(content).digest("hex");
      if (checksum !== claim.document.checksum_sha256) throw new ProcessingError("CHECKSUM_MISMATCH", "Stored file checksum does not match");
      
      const extracted = await this.extractor.extract(claim.document, content);
      const rawChecksum = crypto.createHash("sha256").update(extracted.raw_text).digest("hex");
      
      await this.repository.saveExtraction(claim, extracted.raw_text, rawChecksum, extracted.structured_document);
      
      // Document Reference Extraction
      if (extracted.structured_document && this.relationRepo && this.documentRepo) {
        const references = this.referenceExtractor.extractReferences(extracted.structured_document);
        for (const ref of references) {
          if (ref.targetDocumentCode) {
            const targetDoc = await this.documentRepo.findByCode(ref.targetDocumentCode);
            if (targetDoc && targetDoc.id !== documentId) {
              await this.relationRepo.create({
                source_document_id: documentId,
                target_document_id: targetDoc.id,
                relation_type: "REFERENCES",
                note: `Tự động trích xuất từ trang ${ref.sourcePage}`,
                created_by: claim.document.created_by,
                created_at: new Date()
              }).catch(() => { /* ignore duplicate or error */ });
            }
          }
        }
      }

      let blocksToChunk = extracted.blocks;
      if (extracted.structured_document) {
        const semanticChunks = this.semanticConverter.convert(extracted.structured_document);
        blocksToChunk = semanticChunks.map(sc => ({
          content: sc.text,
          page_from: sc.page,
          page_to: sc.page,
          source_location: `page:${sc.page}`,
          elementIds: sc.elementIds,
          elementType: sc.elementType
        }));
      }

      const drafts = chunkBlocks(blocksToChunk, this.config.chunkSize, this.config.overlap);
      if (drafts.length === 0) throw new ProcessingError("NO_TEXT", "No extractable text was found");
      const embeddingStartedAt = Date.now();
      let vectors: readonly (readonly number[])[];
      try { 
        const batchSize = 10;
        const texts = drafts.map((chunk) => chunk.content);
        const allVectors: number[][] = [];
        for (let i = 0; i < texts.length; i += batchSize) {
          const batch = texts.slice(i, i + batchSize);
          const result = await this.embeddings.embedBatch(batch);
          allVectors.push(...(result as number[][]));
        }
        vectors = allVectors;
      }
      finally { const latencyMs = Date.now() - embeddingStartedAt; this.metrics.recordEmbeddingLatency(latencyMs); this.log({ event: "embedding_batch_completed", document_id: documentId, processing_attempt: claim.attempt, model: this.config.model, batch_size: drafts.length, latency_ms: latencyMs }); }
      this.validateVectors(vectors, drafts.length);
      const now = new Date();
      await this.repository.replaceChunks(claim, drafts.map((chunk, index) => ({ ...chunk, document_id: documentId, embedding: [...vectors[index]!], embedding_model: this.config.model, processing_attempt: claim.attempt, created_at: now })));
      const fingerprint = crypto.createHash("sha256").update([claim.document.checksum_sha256, this.config.model, this.config.chunkSize, this.config.overlap].join(":"), "utf8").digest("hex");
      if (!(await this.repository.complete(claim, drafts.length, this.config.model, fingerprint))) throw new ProcessingError("LEASE_LOST", "Processing lease is no longer valid");
      this.metrics.recordSuccess(Date.now() - startedAt);
      this.log({ event: "document_processing_completed", document_id: documentId, processing_attempt: claim.attempt, chunk_count: drafts.length, duration_ms: Date.now() - startedAt });
    } catch (error) {
      const safe = error instanceof ProcessingError ? { code: error.code, message: error.message } : { code: "PROCESSING_FAILED", message: "Document processing failed" };
      await this.repository.fail(claim, safe);
      this.metrics.recordFailure(Date.now() - startedAt);
      this.log({ event: "document_processing_failed", document_id: documentId, processing_attempt: claim.attempt, error_code: safe.code, duration_ms: Date.now() - startedAt });
    }
  }
  async recoverOnStartup(): Promise<void> { await this.repository.markStale(new Date()); }
  async pendingDocumentIds() { return this.repository.listPendingIds(); }
  metricsSnapshot(queueDepth: number) { return this.metrics.snapshot(queueDepth); }
  private validateVectors(vectors: readonly (readonly number[])[], expected: number) { if (vectors.length !== expected) throw new ProcessingError("EMBEDDING_COUNT_INVALID", "Embedding count does not match chunk count"); for (const vector of vectors) if (vector.length !== this.config.dimensions || vector.some((value) => !Number.isFinite(value))) throw new ProcessingError("EMBEDDING_INVALID", "Embedding vector is invalid"); }
}
class ProcessingError extends Error { constructor(readonly code: string, message: string) { super(message); } }
