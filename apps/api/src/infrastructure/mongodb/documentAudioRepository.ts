import { Db, MongoServerError, ObjectId } from "mongodb";
import type { DocumentAudioRecord, DocumentAudioRepository } from "../../domain/documentAudio/types";

type AudioDoc = Omit<DocumentAudioRecord, "document_id" | "created_by"> & { document_id: ObjectId; created_by: ObjectId };
const toMongo = (record: DocumentAudioRecord): AudioDoc => ({ ...record, document_id: new ObjectId(record.document_id), created_by: new ObjectId(record.created_by) });
const fromMongo = (record: AudioDoc): DocumentAudioRecord => ({ ...record, document_id: record.document_id.toHexString(), created_by: record.created_by.toHexString() });

export class MongoDocumentAudioRepository implements DocumentAudioRepository {
  private readonly collection;
  constructor(db: Db) { this.collection = db.collection<AudioDoc>("document_audio"); }
  async ensureIndexes() { await this.collection.createIndex({ document_id: 1 }, { unique: true, name: "document_audio_document_unique" }); }
  async find(documentId: string) {
    if (!ObjectId.isValid(documentId)) return null;
    const record = await this.collection.findOne({ document_id: new ObjectId(documentId) });
    return record ? fromMongo(record) : null;
  }
  async claim(record: DocumentAudioRecord, previousId: string | null, now: Date) {
    if (previousId === null) {
      try { await this.collection.insertOne(toMongo(record)); return true; }
      catch (error) { if (error instanceof MongoServerError && error.code === 11000) return false; throw error; }
    }
    const result = await this.collection.replaceOne({ document_id: new ObjectId(record.document_id), id: previousId, $or: [{ status: { $nin: ["PENDING", "PROCESSING"] } }, { lease_expires_at: { $lte: now } }] }, toMongo(record));
    return result.matchedCount === 1;
  }
  async save(record: DocumentAudioRecord, now: Date, expectedId = record.id) {
    const result = await this.collection.replaceOne({ document_id: new ObjectId(record.document_id), id: expectedId, status: { $in: ["PENDING", "PROCESSING"] }, lease_expires_at: { $gt: now } }, toMongo(record));
    return result.matchedCount === 1;
  }
  async remove(documentId: string, generationId: string, now: Date) {
    return (await this.collection.deleteOne({ document_id: new ObjectId(documentId), id: generationId, status: "PROCESSING", lease_expires_at: { $gt: now } })).deletedCount === 1;
  }
  async renewLease(documentId: string, generationId: string, now: Date, expiresAt: Date) {
    const result = await this.collection.updateOne({ document_id: new ObjectId(documentId), id: generationId, status: { $in: ["PENDING", "PROCESSING"] }, lease_expires_at: { $gt: now } }, { $max: { lease_expires_at: expiresAt } });
    return result.matchedCount === 1;
  }
}
