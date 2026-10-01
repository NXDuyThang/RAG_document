import crypto from "crypto";
import { ConflictError, DependencyUnavailableError } from "../../common/errors/httpErrors";
import type { SpeechProvider, SpeechResult } from "../../infrastructure/elevenlabs/SpeechProvider";
import type { UserRecord } from "../auth/types";
import type { ProcessingRepository } from "../processing/types";
import type { DocumentService } from "./DocumentService";

export class DocumentSpeechService {
  private readonly cache = new Map<string, SpeechResult>();
  private readonly inFlight = new Map<string, Promise<SpeechResult>>();
  constructor(
    private readonly documents: DocumentService,
    private readonly processing: ProcessingRepository,
    private readonly provider: SpeechProvider,
    private readonly maxInputChars: number,
    private readonly maxCacheEntries: number,
  ) {}

  listVoices() { return this.provider.voices; }

  async synthesize(documentId: string, requestedText: string, actor: UserRecord, requestedVoiceId?: string): Promise<SpeechResult & { model: string; voiceId: string }> {
    const document = await this.documents.get(documentId, actor);
    if (document.status !== "READY") throw new ConflictError("Chỉ tài liệu READY mới có thể được đọc");
    const text = requestedText.replace(/\s+/gu, " ").trim();
    const voiceId = requestedVoiceId ?? this.provider.voiceId;
    if (!this.provider.voices.some((voice) => voice.id === voiceId)) throw new ConflictError("Giọng đọc không được cấu hình");
    if (!text || text.length > this.maxInputChars) throw new ConflictError("Đoạn đọc vượt quá giới hạn cấu hình");
    const [rawText, structuredDocument] = await Promise.all([this.processing.getRawText(documentId), this.processing.getStructuredDocument(documentId)]);
    if (!rawText && !structuredDocument) throw new DependencyUnavailableError("Tài liệu chưa có nội dung để đọc");
    const normalizedSource = rawText?.replace(/\s+/gu, " ").trim() ?? "";
    const structuredSources = structuredDocument?.pages.flatMap((page) => page.elements.flatMap((element) => {
      const sources = element.text ? [element.text] : [];
      if (element.caption) sources.push(element.caption);
      for (const row of element.normalized_rows ?? []) sources.push(row.cells.map((cell) => cell.text.trim()).filter(Boolean).join(" — "));
      for (const row of element.rows ?? []) sources.push(row.map((cell) => cell.trim()).filter(Boolean).join(" — "));
      return sources.map((source) => source.replace(/\s+/gu, " ").trim()).filter(Boolean);
    })) ?? [];
    const adjacentStructuredSources = structuredSources.slice(0, -1).map((source, index) => `${source} ${structuredSources[index + 1]}`);
    if (!normalizedSource.includes(text) && !structuredSources.some((source) => source.includes(text)) && !adjacentStructuredSources.some((source) => source.includes(text))) throw new ConflictError("Đoạn đọc không thuộc nội dung hiện tại của tài liệu");
    const key = crypto.createHash("sha256").update(`${documentId}:${document.content_revision ?? 0}:${voiceId}:${this.provider.model}:${text}`).digest("hex");
    let result = this.cache.get(key);
    if (!result) {
      let request = this.inFlight.get(key);
      if (!request) {
        request = this.provider.synthesize(text, voiceId);
        this.inFlight.set(key, request);
      }
      try { result = await request; }
      finally { this.inFlight.delete(key); }
      this.cache.set(key, result);
      while (this.cache.size > this.maxCacheEntries) this.cache.delete(this.cache.keys().next().value as string);
    }
    return { ...result, model: this.provider.model, voiceId };
  }
}
