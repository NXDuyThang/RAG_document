import crypto from "crypto";
import type { EmbeddingProvider } from "../../infrastructure/ollama/EmbeddingProvider";
import type { StorageService } from "../../infrastructure/storage/StorageService";
import { chunkBlocks } from "./Chunker";
import type { ChunkRecord, ProcessingRepository, TextExtractor } from "./types";
import { ProcessingError } from "./types";
import type { ProcessingProgressDto } from "@document-rag/contracts";
import { ProcessingMetrics } from "./ProcessingMetrics";
import { SemanticConverter } from "./SemanticConverter";
import { StructureNormalizer } from "./StructureNormalizer";
import { TableNormalizer } from "./TableNormalizer";
import { embedTextChunks } from "./EmbeddingChunker";
import type { DocumentSummaryGenerator } from "./DocumentSummaryGenerator";

export class ProcessingService {
  private semanticConverter = new SemanticConverter();
  private structureNormalizer = new StructureNormalizer();
  private tableNormalizer = new TableNormalizer();
  constructor(private readonly repository: ProcessingRepository, private readonly storage: StorageService, private readonly extractor: TextExtractor, private readonly embeddings: EmbeddingProvider, private readonly config: { chunkSize: number; overlap: number; dimensions: number; model: string; leaseMs: number; embeddingEnabled?: boolean; batchSize?: number; maxRecoveries?: number; inputPrefix?: string }, private readonly metrics = new ProcessingMetrics(), private readonly log: (event: Record<string, unknown>) => void = () => undefined, private readonly summaryGenerator?: DocumentSummaryGenerator, private readonly onIndexed?: (documentId: string) => Promise<void>) {}
  async process(documentId: string): Promise<void> {
    const leaseId = crypto.randomUUID();
    const claim = await this.repository.claim(documentId, leaseId, new Date(Date.now() + this.config.leaseMs));
    if (!claim) return;
    const startedAt = Date.now();
    const stageDurations: Partial<Record<ProcessingProgressDto["stage"], number>> = {};
    let stageStartedAt = startedAt;
    let progress: ProcessingProgressDto = { stage: "READING", percent: 3, updated_at: new Date().toISOString() };
    let leaseLost = false;
    let renewing: Promise<void> | undefined;
    const heartbeat = async (): Promise<void> => {
      if (renewing) return renewing;
      if (leaseLost) throw new ProcessingError("LEASE_LOST", "Processing lease is no longer valid");
      renewing = (async () => {
        if (this.repository.renewLease && !await this.repository.renewLease(claim, new Date(Date.now() + this.config.leaseMs), progress)) {
          leaseLost = true;
          throw new ProcessingError("LEASE_LOST", "Processing lease is no longer valid");
        }
      })();
      try { await renewing; } finally { renewing = undefined; }
    };
    const report = async (stage: ProcessingProgressDto["stage"], percent: number, completed?: number, total?: number) => {
      if (renewing) await renewing;
      if (stage !== progress.stage) {
        stageDurations[progress.stage] = (stageDurations[progress.stage] ?? 0) + Date.now() - stageStartedAt;
        stageStartedAt = Date.now();
      }
      progress = { stage, percent, ...(completed !== undefined ? { completed_units: completed } : {}), ...(total !== undefined ? { total_units: total } : {}), updated_at: new Date().toISOString() };
      await heartbeat();
    };
    const timer = setInterval(() => { void heartbeat().catch(() => { leaseLost = true; }); }, Math.max(1, Math.floor(this.config.leaseMs / 3)));
    timer.unref();
    try {
      await report("READING", 3);
      let structuredDocument;
      const resumeExtraction = claim.document.processing_resume && claim.document.processing_checkpoint_attempt !== undefined;
      if (claim.document.processing_source === "CONTENT" || resumeExtraction) {
        await report("NORMALIZING", 35);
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
        await report("EXTRACTING", 10);
        let lastExtractionReportAt = 0;
        const extracted = await this.extractor.extract(claim.document, content, async (completed, total) => {
          // Match the reader's polling cadence rather than writing after every page or image.
          if (Date.now() - lastExtractionReportAt < Math.min(3000, this.config.leaseMs / 3)) return;
          lastExtractionReportAt = Date.now();
          if (total && claim.document.file_type === "DOCX") {
            await report("EXTRACTING", 10 + Math.ceil(24 * completed / total));
          } else {
            await report("EXTRACTING", 15, completed);
          }
        });
        if (extracted.ocrIssues) this.log({
          event: "document_ocr_partial", document_id: documentId, processing_attempt: claim.attempt,
          failed_images: extracted.ocrIssues.failedImages, skipped_images: extracted.ocrIssues.skippedImages,
          error_codes: extracted.ocrIssues.errorCodes,
        });
        await report("NORMALIZING", 35);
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
      await report("CHUNKING", 42);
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
      const embeddingFingerprint = crypto.createHash("sha256").update(JSON.stringify([this.config.model, this.config.dimensions, this.config.embeddingEnabled !== false, this.config.inputPrefix ?? ""])).digest("hex");
      const records: ChunkRecord[] = [];
      const incremental = Boolean(this.repository.saveChunkBatch && this.repository.finishChunkBatches);
      let completedChunks = 0;
      const cached = resumeExtraction && this.repository.getCheckpointChunks
        ? await this.repository.getCheckpointChunks(claim, this.config.model) : [];
      const byHash = new Map(cached.filter((chunk) => chunk.embedding_fingerprint === embeddingFingerprint && chunk.embedding.length === this.config.dimensions && chunk.embedding.every(Number.isFinite)).map((chunk) => [chunk.content_hash, chunk.embedding]));
      try {
        const batchSize = this.config.batchSize ?? 10;
        await report("EMBEDDING", 45, 0, drafts.length);
        for (let offset = 0; offset < drafts.length;) {
          let batch = drafts.slice(offset, offset + batchSize);
          if (this.config.embeddingEnabled !== false && ["TXT", "MD"].includes(claim.document.file_type)) {
            const refined = await embedTextChunks(batch, this.embeddings, byHash, this.config.dimensions, heartbeat);
            drafts.splice(offset, batch.length, ...refined);
            for (let index = offset; index < drafts.length; index++) drafts[index]!.chunk_index = index;
            batch = drafts.slice(offset, offset + refined.length);
          }
          const missing = [...new Map(batch.filter((chunk) => !byHash.has(chunk.content_hash)).map((chunk) => [chunk.content_hash, chunk])).values()];
          const vectors = missing.length === 0 ? [] : this.config.embeddingEnabled === false
            ? missing.map(() => new Array<number>(this.config.dimensions).fill(0))
            : await this.embeddings.embedBatch(missing.map((chunk) => chunk.content));
          this.validateVectors(vectors, missing.length);
          missing.forEach((chunk, index) => byHash.set(chunk.content_hash, [...vectors[index]!]));
          await heartbeat();
          const now = new Date();
          const chunkRecords = batch.map((chunk): ChunkRecord => ({ ...chunk, document_id: documentId, document_version: claim.document.version ?? null, content_revision: contentRevision, embedding: byHash.get(chunk.content_hash)!, embedding_model: this.config.model, embedding_fingerprint: embeddingFingerprint, processing_attempt: claim.attempt, created_at: now }));
          await this.repository.saveChunkBatch?.(claim, chunkRecords);
          if (!incremental) records.push(...chunkRecords);
          completedChunks += chunkRecords.length;
          offset += batch.length;
          await report("EMBEDDING", Math.floor(45 + 45 * completedChunks / drafts.length), completedChunks, drafts.length);
        }
      }
      finally { const latencyMs = Date.now() - embeddingStartedAt; this.metrics.recordEmbeddingLatency(latencyMs); this.log({ event: "embedding_batch_completed", document_id: documentId, processing_attempt: claim.attempt, model: this.config.model, batch_size: drafts.length, latency_ms: latencyMs }); }
      await heartbeat();
      if (incremental) await this.repository.finishChunkBatches!(claim, completedChunks);
      else await this.repository.replaceChunks(claim, records);
      await report("EMBEDDING", 94);
      const summary = { status: this.summaryGenerator?.isEnabled() ? "PENDING" as const : "DISABLED" as const, updatedAt: new Date() };
      const fingerprint = crypto.createHash("sha256").update([canonicalHash, claim.document.version ?? "", contentRevision, this.config.model, this.config.chunkSize, this.config.overlap].join(":"), "utf8").digest("hex");
      clearInterval(timer);
      if (renewing) await renewing;
      await heartbeat();
      if (!(await this.repository.complete(claim, drafts.length, this.config.model, fingerprint, contentRevision, summary))) throw new ProcessingError("LEASE_LOST", "Processing lease is no longer valid");
      if (summary.status === "PENDING") {
        try { await this.onIndexed?.(documentId); }
        catch { this.log({ event: "document_summary_enqueue_deferred", document_id: documentId }); }
      }
      this.metrics.recordSuccess(Date.now() - startedAt);
      this.log({ event: "document_processing_completed", document_id: documentId, processing_attempt: claim.attempt, chunk_count: drafts.length, duration_ms: Date.now() - startedAt });
    } catch (error) {
      const safe = error instanceof ProcessingError ? { code: error.code, message: error.message } : { code: "PROCESSING_FAILED", message: "Không thể xử lý tài liệu. Vui lòng kiểm tra dịch vụ và thử lại." };
      await this.repository.fail(claim, safe);
      this.metrics.recordFailure(Date.now() - startedAt);
      this.log({ event: "document_processing_failed", document_id: documentId, processing_attempt: claim.attempt, error_code: safe.code, duration_ms: Date.now() - startedAt });
    } finally {
      clearInterval(timer); if (renewing) await renewing.catch(() => undefined);
      stageDurations[progress.stage] = (stageDurations[progress.stage] ?? 0) + Date.now() - stageStartedAt;
      this.log({ event: "document_processing_timing", document_id: documentId, processing_attempt: claim.attempt, total_ms: Date.now() - startedAt, stages_ms: stageDurations });
    }
  }
  async recoverOnStartup(): Promise<void> { await this.repository.markStale(new Date(), this.config.maxRecoveries ?? 3); }
  async prepareMissingSummaries(): Promise<string[]> {
    if (!this.summaryGenerator?.isEnabled() || !this.repository.queueMissingSummaries) return [];
    return this.repository.queueMissingSummaries();
  }
  async pendingDocumentIds() { return this.repository.listPendingIds(); }
  metricsSnapshot(queueDepth: number) { return this.metrics.snapshot(queueDepth); }
  private contentHash(document: import("./types").StructuredDocument) { return crypto.createHash("sha256").update(JSON.stringify(document), "utf8").digest("hex"); }
  private validateVectors(vectors: readonly (readonly number[])[], expected: number) { if (vectors.length !== expected) throw new ProcessingError("EMBEDDING_COUNT_INVALID", "Embedding count does not match chunk count"); for (const vector of vectors) if (vector.length !== this.config.dimensions || vector.some((value) => !Number.isFinite(value))) throw new ProcessingError("EMBEDDING_INVALID", "Embedding vector is invalid"); }
}
