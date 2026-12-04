import crypto from "crypto";
import { Collection, Db, ObjectId } from "mongodb";
import type { DocumentRecord } from "../../domain/documents/types";
import type { AiSummaryResult, ChunkRecord, ProcessingClaim, ProcessingRepository, StructuredDocument, SummaryClaim, SummaryRepository } from "../../domain/processing/types";

interface MongoDocument extends Omit<DocumentRecord, "id" | "category_id" | "department_id" | "allowed_department_ids" | "allowed_user_ids" | "created_by" | "deleted_by"> { _id: ObjectId; category_id: ObjectId; department_id: ObjectId; allowed_department_ids: ObjectId[]; allowed_user_ids: ObjectId[]; created_by: ObjectId; deleted_by?: ObjectId }
interface MongoChunk extends Omit<ChunkRecord, "document_id"> { _id: ObjectId; document_id: ObjectId }
interface Extraction { _id: ObjectId; document_id: ObjectId; processing_attempt: number; raw_text: string; raw_checksum_sha256: string; raw_structured_document?: StructuredDocument; created_at: Date }
interface MongoDocumentContent { _id: ObjectId; document_id: ObjectId; structured_document: StructuredDocument; content_hash: string; content_revision: number; processing_attempt?: number; source_checksum_sha256: string; created_at: Date; updated_at: Date }

const objectId = (value: string) => ObjectId.isValid(value) ? new ObjectId(value) : null;
function fromMongo(value: MongoDocument): DocumentRecord { return { ...value, id: value._id.toHexString(), category_id: value.category_id.toHexString(), department_id: value.department_id.toHexString(), allowed_department_ids: value.allowed_department_ids.map(String), allowed_user_ids: value.allowed_user_ids.map(String), created_by: value.created_by.toHexString(), deleted_by: value.deleted_by?.toHexString() }; }

export class MongoProcessingRepository implements ProcessingRepository, SummaryRepository {
  private readonly documents: Collection<MongoDocument>; private readonly chunks: Collection<MongoChunk>; private readonly extractions: Collection<Extraction>; private readonly contents: Collection<MongoDocumentContent>;
  constructor(db: Db) { this.documents = db.collection("documents"); this.chunks = db.collection("document_chunks"); this.extractions = db.collection("document_extractions"); this.contents = db.collection("document_contents"); }
  async renewLease(claim: ProcessingClaim, expiresAt: Date, progress: import("@document-rag/contracts").ProcessingProgressDto) {
    return (await this.documents.updateOne(this.guard(claim), { $set: { processing_lease_expires_at: expiresAt, processing_progress: progress, updated_at: new Date() } })).matchedCount === 1;
  }
  async getCheckpointChunks(claim: ProcessingClaim, model: string): Promise<ChunkRecord[]> {
    if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST");
    return (await this.chunks.find({ document_id: new ObjectId(claim.document.id), embedding_model: model }).toArray()).map(({ _id, ...chunk }) => { void _id; return { ...chunk, document_id: chunk.document_id.toHexString() }; });
  }
  async saveChunkBatch(claim: ProcessingClaim, chunks: ChunkRecord[]) {
    if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST");
    const documentId = new ObjectId(claim.document.id);
    if (chunks.length) await this.chunks.bulkWrite(chunks.map((chunk) => ({ updateOne: {
      filter: { document_id: documentId, chunk_index: chunk.chunk_index, processing_attempt: { $lte: claim.attempt } },
      update: { $set: { ...chunk, document_id: documentId }, $setOnInsert: { _id: new ObjectId() } }, upsert: true,
    } })));
    if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) {
      await this.chunks.deleteMany({ document_id: documentId, processing_attempt: claim.attempt });
      throw new Error("LEASE_LOST");
    }
  }
  async finishChunkBatches(claim: ProcessingClaim, chunkCount: number) {
    if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST");
    const documentId = new ObjectId(claim.document.id);
    await this.chunks.deleteMany({ document_id: documentId, processing_attempt: { $lt: claim.attempt } });
    if (await this.chunks.countDocuments({ document_id: documentId, processing_attempt: claim.attempt }) !== chunkCount) throw new Error("CHUNK_COUNT_INVALID");
    if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST");
  }
  async ensureIndexes() { await Promise.all([this.documents.createIndex({ status: 1, ai_summary_status: 1, ai_summary_lease_expires_at: 1 }, { name: "documents_summary_backlog" }), this.chunks.createIndexes([{ key: { document_id: 1, chunk_index: 1 }, unique: true, name: "chunks_document_index_unique" }, { key: { document_id: 1 }, name: "chunks_document" }, { key: { content: "text" }, default_language: "none", name: "chunks_content_text" }]), this.extractions.createIndex({ document_id: 1, processing_attempt: 1 }, { unique: true, name: "extractions_document_attempt_unique" }), this.contents.createIndex({ document_id: 1 }, { unique: true, name: "contents_document_unique" })]); }
  async claim(documentId: string, leaseId: string, leaseExpiresAt: Date) { const _id = objectId(documentId); if (!_id) return null; const now = new Date(); const document = await this.documents.findOneAndUpdate({ _id, status: "PENDING", deleted_at: { $exists: false } }, { $set: { status: "PROCESSING", processing_lease_id: leaseId, processing_lease_expires_at: leaseExpiresAt, processing_started_at: now, processing_progress: { stage: "READING", percent: 3, updated_at: now.toISOString() }, ai_summary_status: "PENDING", ai_summary_attempts: 0, updated_at: now }, $inc: { processing_attempts: 1 }, $unset: { processing_error: "", processing_completed_at: "", ai_summary: "", ai_summary_model: "", ai_summary_content_revision: "", ai_summary_updated_at: "", ai_summary_error: "", ai_summary_lease_id: "", ai_summary_lease_expires_at: "" } }, { returnDocument: "after" }); if (!document) return null; if (!document.processing_resume) await this.chunks.deleteMany({ document_id: _id, processing_attempt: { $lt: document.processing_attempts } }); return { document: fromMongo(document), lease_id: leaseId, attempt: document.processing_attempts }; }
  private guard(claim: ProcessingClaim) { return { _id: new ObjectId(claim.document.id), status: "PROCESSING" as const, processing_lease_id: claim.lease_id, processing_attempts: claim.attempt, processing_lease_expires_at: { $gt: new Date() }, deleted_at: { $exists: false } }; }
  async saveExtraction(claim: ProcessingClaim, rawText: string, rawChecksum: string, structuredDocument: StructuredDocument, contentHash: string, rawStructuredDocument?: StructuredDocument) { const documentId = new ObjectId(claim.document.id); if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST"); const now = new Date(); const contentRevision = structuredDocument.revision ?? 0; await this.extractions.updateOne({ document_id: documentId, processing_attempt: claim.attempt }, { $setOnInsert: { _id: new ObjectId(), created_at: now }, $set: { raw_text: rawText, raw_checksum_sha256: rawChecksum, ...(rawStructuredDocument ? { raw_structured_document: rawStructuredDocument } : {}) } }, { upsert: true }); await this.contents.updateOne({ document_id: documentId, $or: [{ processing_attempt: { $exists: false } }, { processing_attempt: { $lte: claim.attempt } }] }, { $setOnInsert: { _id: new ObjectId(), created_at: now }, $set: { structured_document: structuredDocument, content_hash: contentHash, content_revision: contentRevision, source_checksum_sha256: claim.document.checksum_sha256, processing_attempt: claim.attempt, updated_at: now } }, { upsert: true }); await this.documents.updateOne(this.guard(claim), { $set: { content_revision: contentRevision, processing_checkpoint_attempt: claim.attempt, updated_at: now } }); if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) { await this.extractions.deleteOne({ document_id: documentId, processing_attempt: claim.attempt }); await this.contents.deleteOne({ document_id: documentId, processing_attempt: claim.attempt }); throw new Error("LEASE_LOST"); } }
  async saveNormalizedContent(claim: ProcessingClaim, structuredDocument: StructuredDocument, contentHash: string) { const documentId = new ObjectId(claim.document.id); if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST"); const result = await this.contents.updateOne({ document_id: documentId, $or: [{ processing_attempt: { $exists: false } }, { processing_attempt: { $lte: claim.attempt } }] }, { $set: { processing_attempt: claim.attempt, structured_document: structuredDocument, content_hash: contentHash, content_revision: structuredDocument.revision ?? 0, updated_at: new Date() } }); if (result.matchedCount !== 1 || await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST"); await this.documents.updateOne(this.guard(claim), { $set: { processing_checkpoint_attempt: claim.attempt } }); }
  async replaceChunks(claim: ProcessingClaim, chunks: ChunkRecord[]) { if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST"); const documentId = new ObjectId(claim.document.id); const attemptFilter = { document_id: documentId, processing_attempt: claim.attempt }; try { await this.chunks.deleteMany({ document_id: documentId, processing_attempt: { $lte: claim.attempt } }); if (chunks.length) await this.chunks.insertMany(chunks.map((chunk) => ({ ...chunk, _id: new ObjectId(), document_id: documentId }))); if (await this.documents.countDocuments(this.guard(claim), { limit: 1 }) !== 1) throw new Error("LEASE_LOST"); } catch (error) { await this.chunks.deleteMany(attemptFilter); throw error; } }
  async complete(claim: ProcessingClaim, chunkCount: number, embeddingModel: string, processingFingerprint: string, contentRevision: number, summary: AiSummaryResult) { const now = new Date(); const summaryFields = summary.status === "READY" ? { ai_summary_status: summary.status, ai_summary: summary.text, ai_summary_model: summary.model, ai_summary_content_revision: summary.contentRevision, ai_summary_updated_at: summary.updatedAt } : summary.status === "FAILED" ? { ai_summary_status: summary.status, ai_summary_error: summary.error, ai_summary_updated_at: summary.updatedAt } : { ai_summary_status: summary.status, ai_summary_updated_at: summary.updatedAt }; return (await this.documents.updateOne(this.guard(claim), { $set: { status: "READY", chunk_count: chunkCount, embedding_model: embeddingModel, processing_fingerprint: processingFingerprint, content_revision: contentRevision, indexed_content_revision: contentRevision, processing_completed_at: now, processing_progress: { stage: "COMPLETED", percent: 100, updated_at: now.toISOString() }, updated_at: now, ...summaryFields }, $unset: { processing_resume: "", processing_checkpoint_attempt: "", processing_recoveries: "", processing_source: "", processing_lease_id: "", processing_lease_expires_at: "", processing_error: "" } })).modifiedCount === 1; }
  async fail(claim: ProcessingClaim, error: { code: string; message: string }) { const documentId = new ObjectId(claim.document.id); const now = new Date(); const result = await this.documents.updateOne(this.guard(claim), { $set: { status: "FAILED", processing_error: error, processing_completed_at: now, chunk_count: 0, ai_summary_status: "FAILED", ai_summary_error: { code: "SUMMARY_SOURCE_FAILED", message: "Không thể tạo tóm tắt khi xử lý tài liệu thất bại" }, ai_summary_updated_at: now, updated_at: now }, $unset: { processing_lease_id: "", processing_lease_expires_at: "" } }); if (result.modifiedCount === 1) await this.chunks.deleteMany({ document_id: documentId, processing_attempt: claim.attempt }); return result.modifiedCount === 1; }
  async markStale(now: Date, maxRecoveries = 3) {
    const stale = { status: "PROCESSING" as const, deleted_at: { $exists: false }, processing_lease_expires_at: { $lt: now } };
    const failed = await this.documents.updateMany({ ...stale, $expr: { $gte: [{ $ifNull: ["$processing_recoveries", 0] }, maxRecoveries] } }, {
      $set: { status: "FAILED", processing_error: { code: "PROCESSING_RECOVERY_EXHAUSTED", message: "Background processing was interrupted repeatedly; admin retry required" }, processing_completed_at: now, updated_at: now },
      $unset: { processing_lease_id: "", processing_lease_expires_at: "" },
    });
    const recovered = await this.documents.updateMany({ ...stale, $expr: { $lt: [{ $ifNull: ["$processing_recoveries", 0] }, maxRecoveries] } }, {
      $set: { status: "PENDING", processing_resume: true, updated_at: now }, $inc: { processing_recoveries: 1 },
      $unset: { processing_lease_id: "", processing_lease_expires_at: "", processing_error: "" },
    });
    return failed.modifiedCount + recovered.modifiedCount;
  }
  async listPendingIds() { return (await this.documents.find({ status: "PENDING", deleted_at: { $exists: false } }, { projection: { _id: 1 } }).toArray()).map((document) => document._id.toHexString()); }
  async queueMissingSummaries() {
    const candidates = await this.documents.find({
      status: "READY",
      deleted_at: { $exists: false },
      $or: [{ ai_summary_status: { $exists: false } }, { ai_summary_status: "DISABLED" }],
    }, { projection: { _id: 1 } }).toArray();
    const requested: string[] = [];
    for (const candidate of candidates) {
      const now = new Date();
      if (await this.contents.countDocuments({ document_id: candidate._id }, { limit: 1 }) === 0) {
        await this.documents.updateOne({ _id: candidate._id, status: "READY", deleted_at: { $exists: false } }, { $set: { ai_summary_status: "FAILED", ai_summary_error: { code: "SUMMARY_NO_CANONICAL_CONTENT", message: "Không có nội dung đã trích xuất để tạo tóm tắt" }, ai_summary_updated_at: now, updated_at: now } });
        continue;
      }
      const result = await this.documents.updateOne({
        _id: candidate._id,
        status: "READY",
        deleted_at: { $exists: false },
        $or: [{ ai_summary_status: { $exists: false } }, { ai_summary_status: "DISABLED" }],
      }, {
        $set: { ai_summary_status: "PENDING", ai_summary_attempts: 0, updated_at: now },
        $unset: { ai_summary: "", ai_summary_model: "", ai_summary_content_revision: "", ai_summary_updated_at: "", ai_summary_error: "", ai_summary_lease_id: "", ai_summary_lease_expires_at: "" },
      });
      if (result.modifiedCount === 1) requested.push(candidate._id.toHexString());
    }
    return requested;
  }
  private availableSummaryLease() {
    return { $or: [{ ai_summary_lease_expires_at: { $exists: false } }, { ai_summary_lease_expires_at: { $lte: new Date() } }] };
  }
  async listPendingSummaryIds() {
    return (await this.documents.find({ status: "READY", ai_summary_status: "PENDING", deleted_at: { $exists: false }, ...this.availableSummaryLease() }, { projection: { _id: 1 } }).toArray()).map((doc) => doc._id.toHexString());
  }
  async failExhaustedSummaries(maxAttempts: number) {
    await this.documents.updateMany({ status: "READY", ai_summary_status: "PENDING", deleted_at: { $exists: false }, ai_summary_attempts: { $gte: maxAttempts }, ...this.availableSummaryLease() }, {
      $set: { ai_summary_status: "FAILED", ai_summary_error: { code: "SUMMARY_RECOVERY_EXHAUSTED", message: "Tóm tắt bị gián đoạn quá số lần phục hồi cho phép" }, ai_summary_updated_at: new Date() },
      $unset: { ai_summary_lease_id: "", ai_summary_lease_expires_at: "" },
    });
  }
  async claimSummary(documentId: string, leaseId: string, expiresAt: Date, maxAttempts: number): Promise<SummaryClaim | null> {
    const _id = objectId(documentId);
    if (!_id) return null;
    const document = await this.documents.findOneAndUpdate({ _id, status: "READY", ai_summary_status: "PENDING", deleted_at: { $exists: false }, ...this.availableSummaryLease(), $expr: { $lt: [{ $ifNull: ["$ai_summary_attempts", 0] }, maxAttempts] } }, {
      $set: { ai_summary_lease_id: leaseId, ai_summary_lease_expires_at: expiresAt }, $inc: { ai_summary_attempts: 1 },
    }, { returnDocument: "after" });
    return document ? { document: fromMongo(document), leaseId } : null;
  }
  private summaryGuard(claim: SummaryClaim) {
    return { _id: new ObjectId(claim.document.id), status: "READY" as const, ai_summary_status: "PENDING" as const, deleted_at: { $exists: false },
      ai_summary_lease_id: claim.leaseId, ai_summary_lease_expires_at: { $gt: new Date() }, processing_attempts: claim.document.processing_attempts,
      $expr: { $eq: [{ $ifNull: ["$content_revision", 0] }, claim.document.content_revision ?? 0] },
    };
  }
  async renewSummaryLease(claim: SummaryClaim, expiresAt: Date) {
    return (await this.documents.updateOne(this.summaryGuard(claim), { $set: { ai_summary_lease_expires_at: expiresAt } })).matchedCount === 1;
  }
  async completeSummary(claim: SummaryClaim, summary: AiSummaryResult) {
    if (summary.status === "PENDING" || (summary.status === "READY" && summary.contentRevision !== (claim.document.content_revision ?? 0))) return false;
    const fields = summary.status === "READY"
      ? { ai_summary: summary.text, ai_summary_model: summary.model, ai_summary_content_revision: summary.contentRevision }
      : summary.status === "FAILED" ? { ai_summary_error: summary.error } : {};
    return (await this.documents.updateOne(this.summaryGuard(claim), {
      $set: { ai_summary_status: summary.status, ai_summary_updated_at: summary.updatedAt, updated_at: new Date(), ...fields },
      $unset: { ai_summary_lease_id: "", ai_summary_lease_expires_at: "", ...(summary.status === "READY" ? { ai_summary_error: "" } : { ai_summary: "", ai_summary_model: "", ai_summary_content_revision: "" }) },
    })).modifiedCount === 1;
  }
  async getRawText(documentId: string) { const _id = objectId(documentId); if (!_id) return null; const ext = await this.extractions.findOne({ document_id: _id }, { sort: { processing_attempt: -1 }, projection: { raw_text: 1 } }); return ext ? ext.raw_text : null; }
  async getStructuredDocument(documentId: string) { const _id = objectId(documentId); if (!_id) return null; const doc = await this.contents.findOne({ document_id: _id }, { projection: { structured_document: 1 } }); return doc ? doc.structured_document : null; }
  async requestContentReindex(documentId: string) { const _id = objectId(documentId); if (!_id || await this.contents.countDocuments({ document_id: _id }, { limit: 1 }) === 0) return "NOT_FOUND" as const; const now = new Date(); const result = await this.documents.updateOne({ _id, status: "READY", deleted_at: { $exists: false } }, { $set: { status: "PENDING", processing_source: "CONTENT", chunk_count: 0, updated_at: now }, $unset: { processing_progress: "", processing_resume: "", processing_checkpoint_attempt: "", processing_recoveries: "", processing_error: "", processing_fingerprint: "", processing_completed_at: "" } }); return result.modifiedCount === 1 ? "REQUESTED" as const : "CONFLICT" as const; }
  async requestOriginalReprocess(documentId: string) { const _id = objectId(documentId); if (!_id || await this.documents.countDocuments({ _id, deleted_at: { $exists: false } }, { limit: 1 }) === 0) return "NOT_FOUND" as const; const now = new Date(); const result = await this.documents.updateOne({ _id, status: "READY", deleted_at: { $exists: false } }, { $set: { status: "PENDING", processing_source: "ORIGINAL", chunk_count: 0, updated_at: now }, $unset: { processing_progress: "", processing_resume: "", processing_checkpoint_attempt: "", processing_recoveries: "", processing_error: "", processing_fingerprint: "", processing_completed_at: "" } }); return result.modifiedCount === 1 ? "REQUESTED" as const : "CONFLICT" as const; }
  async updateStructuredDocument(documentId: string, expectedRevision: number, structuredDocument: StructuredDocument) { const _id = objectId(documentId); if (!_id) return "NOT_FOUND" as const; const revisionFilter = expectedRevision === 0 ? { $or: [{ "structured_document.revision": 0 }, { "structured_document.revision": { $exists: false } }] } : { "structured_document.revision": expectedRevision }; const nextDocument = { ...structuredDocument, documentId, revision: expectedRevision + 1 }; const now = new Date(); const contentHash = crypto.createHash("sha256").update(JSON.stringify(nextDocument), "utf8").digest("hex"); const result = await this.contents.updateOne({ document_id: _id, ...revisionFilter }, { $set: { structured_document: nextDocument, content_hash: contentHash, content_revision: expectedRevision + 1, updated_at: now } }); if (result.matchedCount === 0) return await this.contents.countDocuments({ document_id: _id }, { limit: 1 }) === 0 ? "NOT_FOUND" as const : "CONFLICT" as const; await this.documents.updateOne({ _id, status: "READY", deleted_at: { $exists: false } }, { $set: { status: "PENDING", processing_source: "CONTENT", content_revision: expectedRevision + 1, chunk_count: 0, updated_at: now }, $unset: { processing_progress: "", processing_resume: "", processing_checkpoint_attempt: "", processing_recoveries: "", processing_error: "", processing_fingerprint: "", processing_completed_at: "" } }); return "UPDATED" as const; }
}
