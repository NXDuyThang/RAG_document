import crypto from "crypto";
import type { EmbeddingProvider } from "../../infrastructure/ollama/EmbeddingProvider";
import type { StorageService } from "../../infrastructure/storage/StorageService";
import { chunkBlocks } from "./Chunker";
import type { ProcessingRepository, TextExtractor } from "./types";
import { ProcessingMetrics } from "./ProcessingMetrics";
import { SemanticConverter } from "./SemanticConverter";
import { StructureNormalizer } from "./StructureNormalizer";
import { TableNormalizer } from "./TableNormalizer";
import type { DocumentSummaryGenerator } from "./DocumentSummaryGenerator";

export class ProcessingService {
  private semanticConverter = new SemanticConverter();
  private structureNormalizer = new StructureNormalizer();
  private tableNormalizer = new TableNormalizer();
  constructor(private readonly repository: ProcessingRepository, private readonly storage: StorageService, private readonly extractor: TextExtractor, private readonly embeddings: EmbeddingProvider, private readonly config: { chunkSize: number; overlap: number; dimensions: number; model: string; leaseMs: number; embeddingEnabled?: boolean }, private readonly metrics = new ProcessingMetrics(), private readonly log: (event: Record<string, unknown>) => void = () => undefined, private readonly summaryGenerator?: DocumentSummaryGenerator) {}
  async process(documentId: string): Promise<void> {
    const leaseId = crypto.randomUUID();
    const claim = await this.repository.claim(documentId, leaseId, new Date(Date.now() + this.config.leaseMs));
    if (!claim) return;
    const startedAt = Date.now();
    try {
      let structuredDocument;
      if (claim.document.processing_source === "CONTENT") {
        structuredDocument = await this.repository.getStructuredDocument(documentId);
        if (!structuredDocument) throw new ProcessingError("STRUCTURED_CONTENT_MISSING", "Canonical structured content was not found");
        // Rebuild derived headers/rows from retained raw rows so reindexing can
        // apply newer normalizer fixes to content created by an older version.
        structuredDocument = this.tableNormalizer.normalize(structuredDocument, { force: true });
        await this.repository.saveNormalizedContent(claim, structuredDocument, this.contentHash(structuredDocument));
      } else {
        const content = await this.storage.read(claim.document.storage_key);
        const checksum = crypto.createHash("sha256").update(content).digest("hex");
        if (checksum !== claim.document.checksum_sha256) throw new ProcessingError("CHECKSUM_MISMATCH", "Stored file checksum does not match");
        const extracted = await this.extractor.extract(claim.document, content);
        const logicalDocument = claim.document.file_type === "PDF"
          ? this.structureNormalizer.normalize(extracted.structured_document)
          : extracted.structured_document;
        structuredDocument = this.tableNormalizer.normalize(logicalDocument, { force: true });
        const rawChecksum = crypto.createHash("sha256").update(extracted.raw_text).digest("hex");
        const canonicalHash = this.contentHash(structuredDocument);
        await this.repository.saveExtraction(claim, extracted.raw_text, rawChecksum, structuredDocument, canonicalHash, extracted.structured_document);
      }

      const contentRevision = structuredDocument.revision ?? 0;
      const canonicalHash = this.contentHash(structuredDocument);
      const semanticChunks = this.semanticConverter.convert(structuredDocument);
      const blocksToChunk = semanticChunks.map((semanticChunk) => ({
        content: semanticChunk.text,
        page_from: semanticChunk.source_type === "spreadsheet" ? undefined : semanticChunk.page,
        page_to: semanticChunk.source_type === "spreadsheet" ? undefined : semanticChunk.page,
        source_location: semanticChunk.source_location ?? `page:${semanticChunk.page}`,
        heading_path: semanticChunk.heading_path,
        section_number: semanticChunk.section_number,
        section_title: semanticChunk.section_title,
        element_ids: semanticChunk.element_ids,
        content_type: semanticChunk.content_type,
        source_type: semanticChunk.source_type,
        sheet_name: semanticChunk.sheet_name,
        range: semanticChunk.range,
        row_from: semanticChunk.row_from,
        row_to: semanticChunk.row_to,
        column_from: semanticChunk.column_from,
        column_to: semanticChunk.column_to,
        table_id: semanticChunk.table_id,
        source_row_ids: semanticChunk.source_row_ids,
      }));

      const drafts = chunkBlocks(blocksToChunk, this.config.chunkSize, this.config.overlap);
      if (drafts.length === 0) throw new ProcessingError("NO_TEXT", "No extractable text was found");
      const embeddingStartedAt = Date.now();
      let vectors: readonly (readonly number[])[];
      try { 
        const batchSize = 10;
        const texts = drafts.map((chunk) => chunk.content);
        if (this.config.embeddingEnabled === false) {
          vectors = texts.map(() => new Array(this.config.dimensions).fill(0));
        } else {
          const allVectors: number[][] = [];
          for (let i = 0; i < texts.length; i += batchSize) {
            const batch = texts.slice(i, i + batchSize);
            const result = await this.embeddings.embedBatch(batch);
            allVectors.push(...(result as number[][]));
          }
          vectors = allVectors;
        }
      }
      finally { const latencyMs = Date.now() - embeddingStartedAt; this.metrics.recordEmbeddingLatency(latencyMs); this.log({ event: "embedding_batch_completed", document_id: documentId, processing_attempt: claim.attempt, model: this.config.model, batch_size: drafts.length, latency_ms: latencyMs }); }
      this.validateVectors(vectors, drafts.length);
      const now = new Date();
      await this.repository.replaceChunks(claim, drafts.map((chunk, index) => ({ ...chunk, document_id: documentId, document_version: claim.document.version ?? null, content_revision: contentRevision, embedding: [...vectors[index]!], embedding_model: this.config.model, processing_attempt: claim.attempt, created_at: now })));
      const summary = this.summaryGenerator
        ? await this.summaryGenerator.generate(claim.document.title, semanticChunks.map((chunk) => chunk.text), contentRevision)
        : { status: "DISABLED" as const, updatedAt: new Date() };
      this.log({ event: "document_summary_completed", document_id: documentId, processing_attempt: claim.attempt, summary_status: summary.status, ...(summary.status === "READY" ? { model: summary.model } : {}), ...(summary.status === "FAILED" ? { error_code: summary.error.code } : {}) });
      const fingerprint = crypto.createHash("sha256").update([canonicalHash, claim.document.version ?? "", contentRevision, this.config.model, this.config.chunkSize, this.config.overlap].join(":"), "utf8").digest("hex");
      if (!(await this.repository.complete(claim, drafts.length, this.config.model, fingerprint, contentRevision, summary))) throw new ProcessingError("LEASE_LOST", "Processing lease is no longer valid");
      this.metrics.recordSuccess(Date.now() - startedAt);
      this.log({ event: "document_processing_completed", document_id: documentId, processing_attempt: claim.attempt, chunk_count: drafts.length, duration_ms: Date.now() - startedAt });
    } catch (error) {
      const safe = error instanceof ProcessingError ? { code: error.code, message: error.message } : { code: "PROCESSING_FAILED", message: error instanceof Error ? error.message : "Document processing failed" };
      await this.repository.fail(claim, safe);
      this.metrics.recordFailure(Date.now() - startedAt);
      this.log({ event: "document_processing_failed", document_id: documentId, processing_attempt: claim.attempt, error_code: safe.code, duration_ms: Date.now() - startedAt });
    }
  }
  async recoverOnStartup(): Promise<void> { await this.repository.markStale(new Date()); }
  async prepareMissingSummaries(): Promise<string[]> {
    if (!this.summaryGenerator?.isEnabled() || !this.repository.requestMissingSummaryReindexes) return [];
    return this.repository.requestMissingSummaryReindexes();
  }
  async pendingDocumentIds() { return this.repository.listPendingIds(); }
  metricsSnapshot(queueDepth: number) { return this.metrics.snapshot(queueDepth); }
  private contentHash(document: import("./types").StructuredDocument) { return crypto.createHash("sha256").update(JSON.stringify(document), "utf8").digest("hex"); }
  private validateVectors(vectors: readonly (readonly number[])[], expected: number) { if (vectors.length !== expected) throw new ProcessingError("EMBEDDING_COUNT_INVALID", "Embedding count does not match chunk count"); for (const vector of vectors) if (vector.length !== this.config.dimensions || vector.some((value) => !Number.isFinite(value))) throw new ProcessingError("EMBEDDING_INVALID", "Embedding vector is invalid"); }
}
class ProcessingError extends Error { constructor(readonly code: string, message: string) { super(message); } }
