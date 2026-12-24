import crypto from "crypto";
import { BSON } from "mongodb";
import type { DocumentAudioDto } from "@document-rag/contracts";
import { NotFoundError } from "../../common/errors/AppError";
import { ConflictError, DependencyUnavailableError, ForbiddenError } from "../../common/errors/httpErrors";
import type { UserRecord, UserRepository } from "../auth/types";
import type { DocumentService } from "../documents/DocumentService";
import type { ProcessingRepository } from "../processing/types";
import type { SpeechProvider } from "../../infrastructure/elevenlabs/SpeechProvider";
import { ElevenLabsSpeechError } from "../../infrastructure/elevenlabs/ElevenLabsSpeechProvider";
import { VieNeuSpeechError } from "../../infrastructure/vieneu/VieNeuSpeechProvider";
import type { StorageService } from "../../infrastructure/storage/StorageService";
import { buildTtsEntries, splitTtsEntries } from "../documents/TtsNormalizer";
import type { DocumentAudioRecord, DocumentAudioRepository, DocumentAudioVersion } from "./types";

interface Options { maxInputChars: number; maxSections: number; maxAudioBytes: number; leaseMs: number; maxVersions?: number }

export class DocumentAudioService {
  private readonly tasks = new Set<Promise<void>>();
  private readonly controllers = new Set<AbortController>();
  constructor(private readonly repo: DocumentAudioRepository, private readonly documents: DocumentService, private readonly processing: ProcessingRepository, private readonly storage: StorageService, private readonly provider: SpeechProvider | undefined, private readonly options: Options, private readonly users?: UserRepository) {}

  private assertManager(actor: UserRecord) { if (actor.role !== "ADMIN") throw new ForbiddenError(); }
  private async currentManager(actor: UserRecord) {
    if (!this.users) return actor;
    const current = await this.users.findById(actor.id);
    if (!current || current.status !== "ACTIVE" || current.role !== "ADMIN" || current.token_version !== actor.token_version) throw new ForbiddenError();
    return current;
  }
  private async assertSource(record: DocumentAudioRecord, actor: UserRecord) {
    const current = await this.documents.get(record.document_id, await this.currentManager(actor));
    const canonical = await this.processing.getStructuredDocument(record.document_id);
    if (current.status !== "READY" || (current.file_revision ?? 0) !== record.file_revision || (current.content_revision ?? 0) !== record.content_revision || !canonical || this.sourceHash(current.title, canonical) !== record.source_hash) throw new ConflictError("Tài liệu đã thay đổi khi tạo âm thanh");
  }
  private busy(record: DocumentAudioRecord) { return (record.status === "PENDING" || record.status === "PROCESSING") && record.lease_expires_at.getTime() > Date.now(); }
  private sourceHash(title: string, structured: NonNullable<Awaited<ReturnType<ProcessingRepository["getStructuredDocument"]>>>) {
    return crypto.createHash("sha256").update(JSON.stringify({ title, revision: structured.revision ?? 0, entries: buildTtsEntries(structured) })).digest("hex");
  }
  private readyVersions(record: DocumentAudioRecord | null): DocumentAudioVersion[] {
    if (!record) return [];
    const { document_id, id, status, is_partial, file_revision, content_revision, source_hash, voice_id, voice_name, model, sections, duration_seconds, created_by, created_at, updated_at, error } = record;
    const current: DocumentAudioVersion = { document_id, id, status, is_partial, file_revision, content_revision, source_hash, voice_id, voice_name, model, sections, duration_seconds, created_by, created_at, updated_at, error };
    return [...(record.status === "READY" ? [current] : []), ...(record.retained_versions ?? [])].filter((version) => version.status === "READY" && version.id !== record.deleting_version_id);
  }
  private dto(record: DocumentAudioVersion & { lease_expires_at?: Date; total_sections?: number }, revision: number, includeCreator: boolean, sourceIsStale = false): DocumentAudioDto {
    const expired = (record.status === "PENDING" || record.status === "PROCESSING") && (record.lease_expires_at?.getTime() ?? 0) <= Date.now();
    const generation_progress = includeCreator && !expired && ["PENDING", "PROCESSING"].includes(record.status) && Number.isSafeInteger(record.total_sections) && record.total_sections! > 0
      ? { completed_sections: Math.min(record.sections.length, record.total_sections!), total_sections: record.total_sections! } : undefined;
    return { ...(generation_progress ? { generation_progress } : {}), id: record.id, status: expired ? "FAILED" : record.status, content_revision: record.content_revision, is_stale: sourceIsStale || record.content_revision !== revision, ...(record.is_partial ? { is_partial: true } : {}), voice_id: record.voice_id, voice_name: record.voice_name, duration_seconds: record.duration_seconds, created_at: record.created_at.toISOString(), updated_at: record.updated_at.toISOString(), ...(includeCreator ? { created_by: record.created_by } : {}), error: expired ? "Quá trình tạo âm thanh bị gián đoạn. Hãy thử lại." : record.error, sections: record.status === "READY" ? record.sections.map((section) => ({ index: section.index, element_id: section.element_id, text: section.text, start_seconds: section.start_seconds, duration_seconds: section.duration_seconds, content_type: section.content_type })) : [] };
  }
  async status(documentId: string, actor: UserRecord) {
    const document = { ...await this.documents.assertReadingAccess(documentId, actor) };
    const record = await this.repo.find(documentId);
    const canonical = record ? await this.processing.getStructuredDocument(documentId) : null;
    const current = await this.documents.assertReadingAccess(documentId, actor);
    if (current.storage_key !== document.storage_key || current.file_revision !== document.file_revision || current.content_revision !== document.content_revision) throw new ConflictError("Nội dung tài liệu đã thay đổi");
    const sourceHash = canonical && this.sourceHash(current.title, canonical);
    const fromCurrentSource = (version: DocumentAudioVersion) => sourceHash === version.source_hash && version.content_revision === (current.content_revision ?? 0);
    const fileRevision = current.file_revision ?? 0;
    const fromCurrentFile = (version: DocumentAudioVersion) => version.file_revision === undefined
      ? fileRevision === 0 || fromCurrentSource(version)
      : version.file_revision === fileRevision;
    const toDto = (version: DocumentAudioVersion) => this.dto(version, current.content_revision ?? 0, actor.role === "ADMIN", !fromCurrentSource(version));
    const versions = this.readyVersions(record).filter(version => actor.role === "ADMIN" || fromCurrentFile(version)).map(toDto);
    const audio = actor.role === "ADMIN" ? record && toDto(record) : versions[0] ?? (record && fromCurrentFile(record) ? toDto(record) : null);
    return { audio, versions, can_manage: actor.role === "ADMIN", can_generate: actor.role === "ADMIN" && Boolean(this.provider) && document.status === "READY", voices: actor.role === "ADMIN" ? this.provider?.voices ?? [] : [] };
  }
  async generate(documentId: string, actor: UserRecord, options: { voice_id?: string; regenerate?: boolean }) {
    this.assertManager(actor);
    actor = { ...await this.currentManager(actor) };
    const document = await this.documents.get(documentId, actor);
    if (document.status !== "READY") throw new ConflictError("Chỉ tài liệu sẵn sàng mới được tạo âm thanh");
    if (!this.provider) throw new DependencyUnavailableError("Dịch vụ tạo âm thanh chưa được bật");
    const voice = this.provider.voices.find((item) => item.id === (options.voice_id ?? this.provider!.voiceId));
    if (!voice) throw new ConflictError("Giọng đọc không được cấu hình");
    const structured = await this.processing.getStructuredDocument(documentId);
    if (!structured) throw new ConflictError("Tài liệu chưa có nội dung chuẩn hóa để tạo âm thanh");
    const revision = structured.revision ?? 0;
    if (revision !== (document.content_revision ?? 0)) throw new ConflictError("Nội dung tài liệu đang thay đổi. Hãy thử lại");
    const entries = buildTtsEntries(structured);
    if (!entries.length) throw new ConflictError("Tài liệu chưa có nội dung có thể đọc");
    const sections = splitTtsEntries([{ element_id: null, text: document.title }, ...entries], this.options.maxInputChars);
    if (sections.length > this.options.maxSections) throw new ConflictError("Nội dung vượt giới hạn tạo âm thanh đã cấu hình");
    const sourceHash = this.sourceHash(document.title, structured);
    const previous = await this.repo.find(documentId);
    if (previous && this.busy(previous)) throw new ConflictError("Âm thanh đang được xử lý");
    const fileRevision = document.file_revision ?? 0;
    if (!options.regenerate && previous?.status === "READY" && !previous.is_partial && (previous.file_revision ?? 0) === fileRevision && previous.source_hash === sourceHash && previous.voice_id === voice.id && previous.model === this.provider.model) return this.dto(previous, revision, true);
    const retained = this.readyVersions(previous);
    if (this.options.maxVersions !== undefined && retained.length >= this.options.maxVersions) throw new ConflictError("Đã đạt giới hạn phiên bản âm thanh. Hãy xóa một bản không cần dùng trước khi tạo thêm.");
    const now = new Date();
    const record: DocumentAudioRecord = { document_id: documentId, id: crypto.randomUUID(), status: "PENDING", file_revision: fileRevision, content_revision: revision, source_hash: sourceHash, voice_id: voice.id, voice_name: voice.name, model: this.provider.model, sections: [], retained_versions: retained, cleanup_keys: [...new Set([...(previous?.cleanup_keys ?? []), ...(previous && previous.status !== "READY" ? previous.sections.map((section) => section.storage_key) : [])])], duration_seconds: 0, created_by: actor.id, created_at: now, updated_at: now, lease_expires_at: new Date(now.getTime() + this.options.leaseMs), error: null };
    record.total_sections = sections.length;
    // MongoDB has a fixed 16 MiB record limit. Reserve space for actual storage
    // keys/timings before spending CPU on a long playlist with retained versions.
    const planned = { ...record, sections: sections.map((input, index) => ({ ...input, index, start_seconds: 0, duration_seconds: 0, content_type: "audio/wav", storage_key: "x".repeat(256) })) };
    if (BSON.calculateObjectSize(planned) > 15 * 1024 * 1024) throw new ConflictError("Thông tin các bản âm thanh vượt dung lượng lưu trữ. Hãy xóa bớt bản âm thanh cũ trước khi tạo bản dài.");
    await this.currentManager(actor);
    if (!await this.repo.claim(record, previous?.id ?? null, now)) throw new ConflictError("Yêu cầu tạo âm thanh khác đã được nhận");
    const response = this.dto(record, revision, true);
    const task = this.process(record, sections, actor);
    this.tasks.add(task);
    void task.then(() => this.tasks.delete(task), () => this.tasks.delete(task));
    return response;
  }
  /** Used by shutdown/tests; all failures are persisted as safe messages. */
  async drain() { await Promise.all([...this.tasks]); }
  async shutdown() { for (const controller of this.controllers) controller.abort(); await this.drain(); await this.provider?.close?.(); }
  private async persist(record: DocumentAudioRecord) {
    const now = new Date();
    record.updated_at = now;
    record.lease_expires_at = new Date(now.getTime() + this.options.leaseMs);
    if (!await this.repo.save(record, now)) throw new ConflictError("Yêu cầu xử lý âm thanh đã hết hiệu lực");
  }
  private async cleanup(record: DocumentAudioRecord) {
    for (const key of [...record.cleanup_keys]) {
      await this.storage.delete(key);
      record.cleanup_keys = record.cleanup_keys.filter((item) => item !== key);
      await this.persist(record);
    }
  }
  private async process(record: DocumentAudioRecord, inputs: Array<{ element_id: string | null; text: string }>, actor: UserRecord) {
    const controller = new AbortController();
    this.controllers.add(controller);
    let renewing: Promise<void> | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const heartbeat = async () => {
      if (controller.signal.aborted) throw new ConflictError("Yêu cầu tạo âm thanh đã hết hiệu lực");
      if (renewing) return renewing;
      renewing = (async () => {
        try {
          await this.currentManager(actor);
          const now = new Date();
          if (this.repo.renewLease && !await this.repo.renewLease(record.document_id, record.id, now, new Date(now.getTime() + this.options.leaseMs))) throw new ConflictError("Yêu cầu tạo âm thanh đã hết hiệu lực");
        } catch (error) { controller.abort(); throw error; }
      })();
      try { await renewing; } finally { renewing = undefined; }
    };
    const stopHeartbeat = async () => { if (timer) clearInterval(timer); await renewing; };
    try {
      record.status = "PROCESSING";
      await this.persist(record);
      timer = setInterval(() => { void heartbeat().catch(() => undefined); }, Math.max(1, Math.min(10000, Math.floor(this.options.leaseMs / 3))));
      timer.unref();
      await this.cleanup(record);
      let bytes = 0;
      for (const input of inputs) {
        // Check current ACL/status/revision before every provider request.
        await this.assertSource(record, actor);
        await heartbeat();
        await this.persist(record);
        const result = await this.provider!.synthesize(input.text, record.voice_id, controller.signal);
        if (controller.signal.aborted) throw new VieNeuSpeechError("CANCELLED");
        await this.assertSource(record, actor);
        const content = Buffer.from(result.audioBase64, "base64");
        bytes += content.length;
        const duration = result.durationSeconds ?? result.alignment.character_end_times_seconds.at(-1) ?? 0;
        if (!content.length || bytes > this.options.maxAudioBytes || !Number.isFinite(duration) || duration <= 0 || !["audio/mpeg", "audio/wav"].includes(result.contentType)) throw new DependencyUnavailableError("Dữ liệu âm thanh không hợp lệ hoặc vượt giới hạn");
        const key = await this.storage.save({ content, mimeType: result.contentType, originalName: `audio-${record.id}-${record.sections.length}.${result.contentType === "audio/mpeg" ? "mp3" : "wav"}` });
        record.sections.push({ index: record.sections.length, ...input, start_seconds: record.duration_seconds, duration_seconds: duration, content_type: result.contentType, storage_key: key });
        record.duration_seconds += duration;
        try { if (controller.signal.aborted) throw new VieNeuSpeechError("CANCELLED"); await this.persist(record); } catch (error) { record.sections.pop(); record.duration_seconds -= duration; await this.storage.delete(key).catch(() => undefined); throw error; }
      }
      await this.assertSource(record, actor);
      await stopHeartbeat();
      if (controller.signal.aborted) throw new VieNeuSpeechError("CANCELLED");
      record.status = "READY";
      await this.persist(record);
    } catch (error) {
      await stopHeartbeat().catch(() => undefined);
      record.error = error instanceof ElevenLabsSpeechError || error instanceof VieNeuSpeechError ? error.message : "Không thể tạo phiên bản âm thanh. Hãy kiểm tra nội dung hoặc thử lại.";
      // Publish only the persisted prefix, after checking the source and ACL again.
      // CAS/lease checks in persist still fence expired or replaced workers.
      if (record.sections.length && !controller.signal.aborted) {
        try {
          await this.assertSource(record, actor);
          record.status = "READY"; record.is_partial = true;
          await this.persist(record);
          return;
        } catch { /* Keep source/access/lease failures non-playable. */ }
      }
      record.status = "FAILED"; record.is_partial = false;
      await this.persist(record).catch(() => undefined);
    } finally { await stopHeartbeat().catch(() => undefined); this.controllers.delete(controller); }
  }
  async remove(documentId: string, actor: UserRecord) {
    const finalize = await this.prepareRemoval(documentId, actor, false);
    await finalize?.();
  }
  /** Delete one saved version while preserving every other playlist and its identity. */
  async removeVersion(documentId: string, audioId: string, actor: UserRecord) {
    this.assertManager(actor);
    await this.documents.get(documentId, actor);
    const previous = await this.repo.find(documentId);
    if (previous && this.busy(previous)) throw new ConflictError("Không thể xóa khi âm thanh đang được xử lý");
    const versions = this.readyVersions(previous);
    const selected = versions.find((version) => version.id === audioId) ?? previous?.retained_versions?.find((version) => version.id === previous.deleting_version_id && version.id === audioId);
    if (!previous || !selected) throw new NotFoundError("Không tìm thấy phiên bản âm thanh");
    const now = new Date();
    const record: DocumentAudioRecord = { ...previous, id: crypto.randomUUID(), status: "PROCESSING", sections: [], retained_versions: [...versions.filter((version) => version.id !== audioId), selected], deleting_version_id: audioId, cleanup_keys: [...new Set([...previous.cleanup_keys, ...selected.sections.map((section) => section.storage_key), ...(previous.status !== "READY" ? previous.sections.map((section) => section.storage_key) : [])])], updated_at: now, lease_expires_at: new Date(now.getTime() + this.options.leaseMs) };
    delete record.total_sections;
    if (!await this.repo.claim(record, previous.id, now)) throw new ConflictError("Âm thanh đang được cập nhật");
    try {
      await this.cleanup(record);
      const remaining = versions.filter((version) => version.id !== audioId);
      const latest = remaining[0];
      if (latest) {
        const replacement: DocumentAudioRecord = { ...latest, retained_versions: remaining.slice(1), cleanup_keys: [], lease_expires_at: record.lease_expires_at };
        if (!await this.repo.save(replacement, new Date(), record.id)) throw new ConflictError("Yêu cầu xóa đã hết hiệu lực");
      } else if (!await this.repo.remove(documentId, record.id, new Date())) throw new ConflictError("Yêu cầu xóa đã hết hiệu lực");
    } catch {
      record.status = "FAILED"; record.error = "Không thể xóa hết tệp âm thanh. Hãy thử xóa lại.";
      await this.persist(record).catch(() => undefined);
      throw new DependencyUnavailableError(record.error);
    }
  }
  /** Keep a generation lock until the parent document mutation finishes, even without Audio. */
  async prepareDocumentDeletion(documentId: string, actor: UserRecord) {
    return this.prepareRemoval(documentId, actor, true);
  }
  private async prepareRemoval(documentId: string, actor: UserRecord, lockIfAbsent: boolean) {
    this.assertManager(actor);
    const document = await this.documents.get(documentId, actor);
    const previous = await this.repo.find(documentId);
    if (!previous && !lockIfAbsent) return;
    if (previous && this.busy(previous)) throw new ConflictError("Không thể xóa khi âm thanh đang được xử lý");
    const now = new Date();
    const record: DocumentAudioRecord = { document_id: documentId, content_revision: document.content_revision ?? 0, source_hash: "", voice_id: "", voice_name: "", model: "", duration_seconds: 0, created_by: actor.id, created_at: now, ...previous, id: crypto.randomUUID(), status: "PROCESSING", sections: [], retained_versions: [], cleanup_keys: [...new Set([...(previous?.cleanup_keys ?? []), ...(previous?.sections.map((section) => section.storage_key) ?? []), ...this.readyVersions(previous).flatMap((version) => version.sections.map((section) => section.storage_key))])], error: null, lease_expires_at: new Date(now.getTime() + this.options.leaseMs), updated_at: now };
    delete record.total_sections;
    if (!await this.repo.claim(record, previous?.id ?? null, now)) throw new ConflictError("Âm thanh đang được cập nhật");
    try {
      await this.cleanup(record);
      return async () => { if (!await this.repo.remove(documentId, record.id, new Date())) throw new ConflictError("Yêu cầu xóa đã hết hiệu lực"); };
    } catch {
      record.status = "FAILED";
      record.error = "Không thể xóa hết tệp âm thanh. Hãy thử xóa lại.";
      await this.persist(record).catch(() => undefined);
      throw new DependencyUnavailableError(record.error);
    }
  }
  /** Public callers must first validate their share; no document/storage identifiers are returned. */
  async sharedAudio(documentId: string, revision: number, title?: string) {
    const record = this.readyVersions(await this.repo.find(documentId))[0];
    if (!record || record.content_revision !== revision) return null;
    if (title !== undefined) {
      const canonical = await this.processing.getStructuredDocument(documentId);
      if (!canonical || this.sourceHash(title, canonical) !== record.source_hash) return null;
    }
    return this.dto(record, revision, false);
  }
  async section(documentId: string, audioId: string, index: number, actor: UserRecord) {
    if ((await this.documents.assertReadingAccess(documentId, actor)).status !== "READY") throw new NotFoundError("Tài liệu chưa sẵn sàng");
    const { versions } = await this.status(documentId, actor);
    if (!versions.some(version => version.id === audioId)) throw new NotFoundError("Phiên bản âm thanh không còn khả dụng");
    const result = await this.readSection(documentId, audioId, index);
    const current = await this.status(documentId, actor);
    if ((await this.documents.assertReadingAccess(documentId, actor)).status !== "READY" || !current.versions.some(version => version.id === audioId)) throw new NotFoundError("Phiên bản âm thanh không còn khả dụng");
    return result;
  }
  async sharedSection(documentId: string, revision: number, audioId: string, index: number, title?: string) {
    if ((await this.sharedAudio(documentId, revision, title))?.id !== audioId) throw new NotFoundError("Phiên bản âm thanh không còn khả dụng");
    return this.readSection(documentId, audioId, index);
  }
  private async readSection(documentId: string, audioId: string, index: number) {
    const record = this.readyVersions(await this.repo.find(documentId)).find((version) => version.id === audioId);
    const section = record?.sections[index];
    if (!record || !section) throw new NotFoundError("Không tìm thấy phần âm thanh");
    try { return { content: await this.storage.read(section.storage_key), contentType: section.content_type }; }
    catch { throw new DependencyUnavailableError("Tệp âm thanh tạm thời không khả dụng"); }
  }
}
