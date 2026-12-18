import type { DocumentAudioRecord, DocumentAudioRepository } from "../../src/domain/documentAudio/types";

export class InMemoryDocumentAudio implements DocumentAudioRepository {
  readonly records = new Map<string, DocumentAudioRecord>();
  async ensureIndexes() {}
  async find(documentId: string) { const record = this.records.get(documentId); return record ? structuredClone(record) : null; }
  async claim(record: DocumentAudioRecord, previousId: string | null, now: Date) {
    const previous = this.records.get(record.document_id);
    if (previousId === null ? Boolean(previous) : !previous || previous.id !== previousId || (["PENDING", "PROCESSING"].includes(previous.status) && previous.lease_expires_at > now)) return false;
    this.records.set(record.document_id, structuredClone(record)); return true;
  }
  async save(record: DocumentAudioRecord, now: Date, expectedId = record.id) {
    const previous = this.records.get(record.document_id);
    if (!previous || previous.id !== expectedId || !["PENDING", "PROCESSING"].includes(previous.status) || previous.lease_expires_at <= now) return false;
    this.records.set(record.document_id, structuredClone(record)); return true;
  }
  async remove(documentId: string, generationId: string, now: Date) {
    const previous = this.records.get(documentId);
    if (!previous || previous.id !== generationId || previous.status !== "PROCESSING" || previous.lease_expires_at <= now) return false;
    return this.records.delete(documentId);
  }
  async renewLease(documentId: string, generationId: string, now: Date, expiresAt: Date) {
    const previous = this.records.get(documentId);
    if (!previous || previous.id !== generationId || !["PENDING", "PROCESSING"].includes(previous.status) || previous.lease_expires_at <= now) return false;
    previous.lease_expires_at = new Date(Math.max(previous.lease_expires_at.getTime(), expiresAt.getTime()));
    return true;
  }
}
