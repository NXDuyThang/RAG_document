import { DocumentAudioService } from "../../src/domain/documentAudio/DocumentAudioService";
import { InMemoryDocumentAudio } from "../helpers/inMemoryDocumentAudio";
import type { DocumentService } from "../../src/domain/documents/DocumentService";
import type { ProcessingRepository, StructuredDocument } from "../../src/domain/processing/types";
import type { UserRecord, UserRepository } from "../../src/domain/auth/types";
import { NotFoundError } from "../../src/common/errors/AppError";
import { splitTtsEntries } from "../../src/domain/documents/TtsNormalizer";
import { ElevenLabsSpeechError } from "../../src/infrastructure/elevenlabs/ElevenLabsSpeechProvider";

const admin = { id: "64a000000000000000000001", role: "ADMIN" } as UserRecord;
const user = { ...admin, role: "USER" } as UserRecord;
export function audioFixture() {
  const document = { id: "64d000000000000000000001", title: "Tài liệu", status: "READY", file_revision: 0, content_revision: 1 };
  const structured: StructuredDocument = { documentId: document.id, type: "structured_document", parserVersion: "2", revision: 1, pages: [{ pageNumber: 1, width: 100, height: 100, elements: [{ id: "p1-e1", type: "paragraph", order: 0, text: "Nội dung hiện tại." }] }] };
  const get = jest.fn(async () => document);
  const documents = { get, assertReadingAccess: get } as unknown as DocumentService;
  const processing = { getStructuredDocument: jest.fn(async () => structured) } as unknown as ProcessingRepository;
  const files = new Map<string, Buffer>();
  let sequence = 0;
  const storage = { save: jest.fn(async ({ content }: { content?: Buffer }) => { const key = `private-${++sequence}`; files.set(key, content!); return key; }), read: jest.fn(async (key: string) => { const content = files.get(key); if (!content) throw new Error("missing"); return content; }), delete: jest.fn(async (key: string) => { files.delete(key); }) };
  const provider = { model: "configured-model", voiceId: "female", voices: [{ id: "female", name: "Giọng nữ" }, { id: "male", name: "Giọng nam" }], synthesize: jest.fn(async (_text: string, _voice?: string) => ({ audioBase64: "WA==", contentType: "audio/mpeg", alignment: { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [2] } })) };
  const repo = new InMemoryDocumentAudio();
  const service = new DocumentAudioService(repo, documents, processing, storage, provider, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 10000 });
  return { service, document, structured, documents, processing, provider, storage, files, repo };
}

describe("stored document audio", () => {
  it("shutdown releases an idle model after draining generation", async () => {
    const f = audioFixture(), close = jest.fn(async () => undefined); Object.assign(f.provider, { close });
    await f.service.generate(f.document.id, admin, {}); await f.service.drain(); await f.service.shutdown();
    expect(close).toHaveBeenCalledTimes(1); expect((await f.repo.find(f.document.id))!.status).toBe("READY");
  });
  it("keeps a long-running section alive while another generation remains fenced", async () => {
    jest.useFakeTimers();
    const f = audioFixture(); let release!: () => void, entered!: () => void;
    const enteredPromise = new Promise<void>(resolve => { entered = resolve; }), wait = new Promise<void>(resolve => { release = resolve; });
    const original = f.provider.synthesize.getMockImplementation()!;
    f.provider.synthesize.mockImplementationOnce(async (...args) => { entered(); await wait; return original(...args); });
    const service = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, f.provider, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 90 });
    try {
      await service.generate(f.document.id, admin, {}); await enteredPromise;
      await jest.advanceTimersByTimeAsync(360);
      expect((await f.repo.find(f.document.id))!.lease_expires_at.getTime()).toBeGreaterThan(Date.now());
      await expect(service.generate(f.document.id, admin, {})).rejects.toMatchObject({ statusCode: 409 });
      release(); await service.drain(); expect((await f.repo.find(f.document.id))!.status).toBe("READY");
      expect(jest.getTimerCount()).toBe(0);
    } finally { release(); await service.drain(); jest.useRealTimers(); }
  });
  it("aborts synthesis after lease ownership changes and never overwrites the replacement", async () => {
    jest.useFakeTimers(); const f = audioFixture(); let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; }); let aborted = false, inSynthesis = false;
    Object.assign(f.provider, { synthesize: jest.fn((_text: string, _voice?: string, signal?: AbortSignal) => new Promise((_resolve, reject) => { inSynthesis = true; signal!.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); }, { once: true }); entered(); })) });
    f.repo.renewLease = async () => { if (!inSynthesis) return true; f.repo.records.get(f.document.id)!.id = "replacement"; return false; };
    const service = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, f.provider, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 90 });
    try {
      await service.generate(f.document.id, admin, {}); await started; await jest.advanceTimersByTimeAsync(30); await service.drain();
      expect(aborted).toBe(true); expect((await f.repo.find(f.document.id))!.id).toBe("replacement"); expect(f.files.size).toBe(0);
    } finally { await service.shutdown(); jest.useRealTimers(); }
  });
  it("revoked manager rights cancel a running section without publishing a new version", async () => {
    jest.useFakeTimers(); const f = audioFixture(), current = { ...admin, status: "ACTIVE", token_version: 0 } as UserRecord;
    const users = { findById: async () => current } as unknown as UserRepository;
    let entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; }); let aborted = false;
    Object.assign(f.provider, { synthesize: jest.fn((_text: string, _voice?: string, signal?: AbortSignal) => new Promise((_resolve, reject) => { signal!.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); }, { once: true }); entered(); })) });
    const service = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, f.provider, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 90 }, users);
    try {
      await service.generate(f.document.id, current, {}); await started; current.role = "USER"; await jest.advanceTimersByTimeAsync(30); await service.drain();
      expect(aborted).toBe(true); expect((await f.repo.find(f.document.id))!.status).toBe("FAILED"); expect(f.files.size).toBe(0);
    } finally { await service.shutdown(); jest.useRealTimers(); }
  });
  it("shutdown aborts local speech and drains the task without leaving a running lease", async () => {
    const f = audioFixture(); let entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; });
    Object.assign(f.provider, { synthesize: jest.fn((_text: string, _voice?: string, signal?: AbortSignal) => new Promise((_resolve, reject) => { signal!.addEventListener("abort", () => reject(new Error("aborted")), { once: true }); entered(); })) });
    await f.service.generate(f.document.id, admin, {}); await started; await f.service.shutdown();
    expect((await f.repo.find(f.document.id))!.status).toBe("FAILED"); expect(f.files.size).toBe(0);
  });
  it("creates over 500 parts without omitting the end of a long document", async () => {
    const f = audioFixture();
    f.structured.pages[0]!.elements = Array.from({ length: 550 }, (_v, order) => ({ id: `part-${order}`, type: "paragraph", order, text: `Phần nội dung số ${order}.` }));
    const service = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, f.provider, { maxInputChars: 900, maxSections: 1000, maxAudioBytes: 10000, leaseMs: 10000 });
    await service.generate(f.document.id, admin, {}); await service.drain();
    const record = (await f.repo.find(f.document.id))!;
    expect(record.status).toBe("READY"); expect(record.is_partial).not.toBe(true); expect(record.sections).toHaveLength(551);
    expect(record.sections.at(-1)?.text).toBe("Phần nội dung số 549.");
    expect(record.duration_seconds).toBe(1102);
  });
  it("rejects oversized version metadata before synthesis and preserves the existing playlist", async () => {
    const f = audioFixture(); await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const record = f.repo.records.get(f.document.id)!; record.sections[0]!.text = "x".repeat(15 * 1024 * 1024);
    const calls = f.provider.synthesize.mock.calls.length;
    await expect(f.service.generate(f.document.id, admin, { regenerate: true })).rejects.toMatchObject({ statusCode: 409 });
    expect(f.provider.synthesize).toHaveBeenCalledTimes(calls); expect(f.repo.records.get(f.document.id)!.id).toBe(record.id); expect(f.files.size).toBe(2);
  });
  it("keeps saved audio playable after its generation engine has been removed", async () => {
    const f = audioFixture();
    const created = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const calls = f.provider.synthesize.mock.calls.length;
    const withoutEngine = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, undefined, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 10000 });
    const status = await withoutEngine.status(f.document.id, admin);
    expect(status).toMatchObject({ can_generate: false, voices: [], audio: { id: created.id, status: "READY" } });
    await expect(withoutEngine.section(f.document.id, created.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    expect(f.provider.synthesize).toHaveBeenCalledTimes(calls);
  });
  it("persists section progress across service recreation, exposes it only to Admin and ends it on READY", async () => {
    const f = audioFixture(); const original = f.provider.synthesize.getMockImplementation()!;
    let releaseFirst!: () => void; let releaseSecond!: () => void; let enteredSecond!: () => void;
    const first = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const second = new Promise<void>((resolve) => { releaseSecond = resolve; });
    const entered = new Promise<void>((resolve) => { enteredSecond = resolve; });
    f.provider.synthesize.mockImplementationOnce(async (...args) => { await first; return original(...args); })
      .mockImplementationOnce(async (...args) => { enteredSecond(); await second; return original(...args); });
    const accepted = await f.service.generate(f.document.id, admin, {});
    try {
      expect(accepted.generation_progress).toEqual({ completed_sections: 0, total_sections: 2 });
      expect((await f.service.status(f.document.id, user)).audio).not.toHaveProperty("generation_progress");
      releaseFirst(); await entered;
      const recreated = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, undefined, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 10000 });
      const state = await recreated.status(f.document.id, admin);
      expect(state.audio).toMatchObject({ status: "PROCESSING", sections: [], generation_progress: { completed_sections: 1, total_sections: 2 } });
      expect(JSON.stringify(state)).not.toContain("private-");
      expect(f.provider.synthesize).toHaveBeenCalledTimes(2);
    } finally { releaseFirst(); releaseSecond(); await f.service.drain(); }
    expect((await f.service.status(f.document.id, admin)).audio).toMatchObject({ status: "READY" });
    expect((await f.service.status(f.document.id, admin)).audio).not.toHaveProperty("generation_progress");
    const retry = await f.service.generate(f.document.id, admin, { regenerate: true });
    expect(retry.generation_progress).toEqual({ completed_sections: 0, total_sections: 2 });
    await f.service.drain();
  });
  it("omits unknown legacy totals and expired generation progress", async () => {
    const f = audioFixture(); await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const record = f.repo.records.get(f.document.id)!;
    record.status = "PROCESSING"; delete record.total_sections;
    expect((await f.service.status(f.document.id, admin)).audio).not.toHaveProperty("generation_progress");
    record.total_sections = 2; record.lease_expires_at = new Date(0);
    const state = await f.service.status(f.document.id, admin);
    expect(state.audio?.status).toBe("FAILED"); expect(state.audio).not.toHaveProperty("generation_progress");
  });
  it("publishes the generated prefix after ElevenLabs runs out of quota, retaining it on retry", async () => {
    const f = audioFixture();
    const original = f.provider.synthesize.getMockImplementation()!;
    f.provider.synthesize.mockImplementationOnce(original).mockRejectedValueOnce(new ElevenLabsSpeechError("quota_exceeded"));
    const partial = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const state = await f.service.status(f.document.id, user);
    expect(state.audio).toMatchObject({ status: "READY", is_partial: true, duration_seconds: 2, error: expect.stringContaining("Hạn mức") });
    expect(state.audio?.sections).toHaveLength(1);
    expect(JSON.stringify(state)).not.toContain("private-");
    await expect(f.service.section(f.document.id, partial.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    await expect(f.service.section(f.document.id, partial.id, 1, user)).rejects.toMatchObject({ statusCode: 404 });
    expect(await f.service.sharedAudio(f.document.id, 1, f.document.title)).toMatchObject({ id: partial.id, is_partial: true });
    const retry = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect(retry.id).not.toBe(partial.id);
    const regenerated = await f.service.status(f.document.id, admin);
    expect(regenerated.versions.map((version) => version.id)).toEqual([retry.id, partial.id]);
    expect(regenerated.versions[0]?.is_partial).toBeUndefined();
    expect(regenerated.versions[1]?.is_partial).toBe(true);
    await f.service.removeVersion(f.document.id, retry.id, admin);
    expect((await f.service.status(f.document.id, user)).audio).toMatchObject({ id: partial.id, is_partial: true });
    await f.service.remove(f.document.id, admin); expect(f.files.size).toBe(0);
  });
  it.each(["provider", "storage", "invalid audio"])("keeps only persisted sections on a later %s failure", async (failure) => {
    const f = audioFixture(); const original = f.provider.synthesize.getMockImplementation()!;
    if (failure === "provider") f.provider.synthesize.mockImplementationOnce(original).mockRejectedValueOnce(new Error("secret-key"));
    if (failure === "storage") f.storage.save.mockImplementationOnce(f.storage.save.getMockImplementation()!).mockRejectedValueOnce(new Error("secret-key"));
    if (failure === "invalid audio") f.provider.synthesize.mockImplementationOnce(original).mockResolvedValueOnce({ audioBase64: "", contentType: "audio/mpeg", alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } });
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const state = await f.service.status(f.document.id, user);
    expect(state.audio).toMatchObject({ status: "READY", is_partial: true, duration_seconds: 2 });
    expect(state.audio?.sections).toHaveLength(1); expect(f.files.size).toBe(1);
    expect(JSON.stringify(state)).not.toContain("secret-key");
  });
  it.each(["revision", "canonical", "access", "lease"])("does not publish partial audio after losing %s validity", async (failure) => {
    const f = audioFixture(); const original = f.provider.synthesize.getMockImplementation()!;
    f.provider.synthesize.mockImplementationOnce(original).mockImplementationOnce(async () => {
      if (failure === "revision") f.document.content_revision += 1;
      if (failure === "canonical") f.structured.pages[0]!.elements[0]!.text = "Nội dung thay đổi";
      if (failure === "access") (f.documents.get as jest.Mock).mockRejectedValue(new NotFoundError());
      if (failure === "lease") f.repo.records.get(f.document.id)!.lease_expires_at = new Date(0);
      throw new ElevenLabsSpeechError("quota_exceeded");
    });
    const accepted = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect(await f.service.sharedAudio(f.document.id, 1, f.document.title)).toBeNull();
    await expect(f.service.sharedSection(f.document.id, 1, accepted.id, 0, f.document.title)).rejects.toMatchObject({ statusCode: 404 });
    expect((await f.repo.find(f.document.id))?.status).not.toBe("READY");
  });
  it("persists a safe actionable quota error and keeps the old playlist playable", async () => {
    const f = audioFixture();
    const old = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    f.provider.synthesize.mockRejectedValueOnce(new ElevenLabsSpeechError("quota_exceeded"));
    await f.service.generate(f.document.id, admin, { regenerate: true }); await f.service.drain();
    const state = await f.service.status(f.document.id, admin);
    expect(state.audio).toMatchObject({ status: "FAILED", error: expect.stringContaining("Hạn mức") });
    expect(state.versions.map((version) => version.id)).toEqual([old.id]);
    await expect(f.service.section(f.document.id, old.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    expect(f.storage.delete).not.toHaveBeenCalled();
  });
  it("stores local WAV sections using container duration without requiring character alignment", async () => {
    const f = audioFixture();
    f.provider.synthesize.mockImplementation(async () => ({ audioBase64: "WA==", contentType: "audio/wav", durationSeconds: 1.25, alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } }));
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect((await f.service.status(f.document.id, user)).audio).toMatchObject({ status: "READY", duration_seconds: 2.5, sections: [{ content_type: "audio/wav", start_seconds: 0, duration_seconds: 1.25 }, { content_type: "audio/wav", start_seconds: 1.25, duration_seconds: 1.25 }] });
  });
  it("stores canonical sections once, reuses ready audio and plays without TTS even after service recreation", async () => {
    const f = audioFixture();
    const accepted = await f.service.generate(f.document.id, admin, {});
    expect(accepted.status).toBe("PENDING");
    await f.service.drain();
    const state = await f.service.status(f.document.id, user);
    expect(state).toMatchObject({ can_manage: false, can_generate: false, voices: [], audio: { status: "READY", content_revision: 1, duration_seconds: 4 } });
    expect(JSON.stringify(state)).not.toContain("private-");
    expect(state.audio).not.toHaveProperty("created_by");
    expect(f.provider.synthesize.mock.calls.map(([text]) => text)).toEqual(["Tài liệu", "Nội dung hiện tại."]);
    expect((await f.service.generate(f.document.id, admin, {})).id).toBe(accepted.id);
    const recreated = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, undefined, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 10000 });
    await expect(recreated.section(f.document.id, accepted.id, 1, user)).resolves.toMatchObject({ content: Buffer.from("X"), contentType: "audio/mpeg" });
    expect(f.provider.synthesize).toHaveBeenCalledTimes(2);
  });
  it("rejects non-managers, unavailable/empty sources, unknown voices and missing documents", async () => {
    const f = audioFixture();
    await expect(f.service.generate(f.document.id, user, {})).rejects.toMatchObject({ statusCode: 403 });
    await expect(f.service.remove(f.document.id, user)).rejects.toMatchObject({ statusCode: 403 });
    await expect(f.service.generate(f.document.id, admin, { voice_id: "unknown" })).rejects.toMatchObject({ statusCode: 409 });
    f.structured.pages = [];
    await expect(f.service.generate(f.document.id, admin, {})).rejects.toMatchObject({ statusCode: 409 });
    (f.documents.get as jest.Mock).mockRejectedValue(new NotFoundError());
    await expect(f.service.status(f.document.id, user)).rejects.toMatchObject({ statusCode: 404 });
    expect(f.provider.synthesize).not.toHaveBeenCalled();
  });
  it("serializes concurrent generation and rejects delete while processing", async () => {
    const f = audioFixture();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    const original = f.provider.synthesize.getMockImplementation()!;
    f.provider.synthesize.mockImplementation(async (...args) => { await pending; return original(...args); });
    const results = await Promise.allSettled([f.service.generate(f.document.id, admin, {}), f.service.generate(f.document.id, admin, {})]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    await expect(f.service.remove(f.document.id, admin)).rejects.toMatchObject({ statusCode: 409 });
    release(); await f.service.drain();
    expect(f.provider.synthesize).toHaveBeenCalledTimes(2);
  });
  it("persists safe failure, retries, regenerates a selected voice and deletes files idempotently", async () => {
    const f = audioFixture();
    f.provider.synthesize.mockRejectedValueOnce(new Error("secret-api-key"));
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect((await f.service.status(f.document.id, admin)).audio).toMatchObject({ status: "FAILED" });
    expect(JSON.stringify(await f.service.status(f.document.id, admin))).not.toContain("secret-api-key");
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const previous = (await f.repo.find(f.document.id))!;
    const regenerated = await f.service.generate(f.document.id, admin, { voice_id: "male", regenerate: true }); await f.service.drain();
    expect(regenerated.id).not.toBe(previous.id);
    expect(f.provider.synthesize).toHaveBeenLastCalledWith("Nội dung hiện tại.", "male", expect.any(AbortSignal));
    expect(f.files.size).toBe(4);
    await expect(f.service.section(f.document.id, previous.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    await f.service.remove(f.document.id, admin); await f.service.remove(f.document.id, admin);
    expect(f.files.size).toBe(0); expect(await f.repo.find(f.document.id)).toBeNull();
  });
  it("fails when content changes during generation and suppresses stale public audio", async () => {
    const f = audioFixture();
    const original = f.provider.synthesize.getMockImplementation()!;
    f.provider.synthesize.mockImplementationOnce(async (...args) => { f.document.content_revision = 2; return original(...args); });
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect((await f.service.status(f.document.id, admin)).audio).toMatchObject({ status: "FAILED", is_stale: true });
    expect(f.provider.synthesize).toHaveBeenCalledTimes(1);
    f.structured.revision = 2;
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    f.document.content_revision = 3;
    expect((await f.service.status(f.document.id, user)).audio?.is_stale).toBe(true);
    expect(await f.service.sharedAudio(f.document.id, 3)).toBeNull();
  });
  it("recovers expired leases, fences stale workers and retains failed cleanup for another delete", async () => {
    const f = audioFixture();
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const record = f.repo.records.get(f.document.id)!;
    record.status = "PROCESSING"; record.lease_expires_at = new Date(0);
    expect((await f.service.status(f.document.id, admin)).audio?.status).toBe("FAILED");
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect(await f.repo.save({ ...record, status: "READY", lease_expires_at: new Date(Date.now() + 10000) }, new Date())).toBe(false);
    f.storage.delete.mockRejectedValueOnce(new Error("storage-secret"));
    await expect(f.service.remove(f.document.id, admin)).rejects.toMatchObject({ statusCode: 503 });
    expect((await f.repo.find(f.document.id))?.cleanup_keys).toHaveLength(2);
    await f.service.remove(f.document.id, admin);
    expect(f.files.size).toBe(0);
  });
  it("marks changed canonical text stale even if a re-extraction reused its revision", async () => {
    const f = audioFixture();
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    f.structured.pages[0]!.elements[0]!.text = "Nội dung được trích xuất lại.";
    expect((await f.service.status(f.document.id, user)).audio?.is_stale).toBe(true);
    expect(await f.service.sharedAudio(f.document.id, 1, f.document.title)).toBeNull();
    const previousId = (await f.repo.find(f.document.id))!.id;
    await expect(f.service.sharedSection(f.document.id, 1, previousId, 0, f.document.title)).rejects.toMatchObject({ statusCode: 404 });
  });
  it("keeps stale audio for the same file and hides archived-file audio from User", async () => {
    const f = audioFixture();
    const audio = await f.service.generate(f.document.id, admin, {});
    await f.service.drain();
    f.document.content_revision += 1;
    expect((await f.service.status(f.document.id, user)).audio).toMatchObject({ id: audio.id, is_stale: true });
    f.document.file_revision += 1;
    expect((await f.service.status(f.document.id, user)).versions).toEqual([]);
    await expect(f.service.section(f.document.id, audio.id, 0, user)).rejects.toMatchObject({ statusCode: 404 });
    expect((await f.service.status(f.document.id, admin)).versions.map(version => version.id)).toEqual([audio.id]);
  });
  it("splits long canonical text within the provider limit without losing Unicode or element ids", () => {
    const parts = splitTtsEntries([{ element_id: "e1", text: "Một đoạn rất dài chứa tiếng Việt 😀 và số 123." }], 12);
    expect(parts.every((part) => part.text.length <= 12 && part.element_id === "e1")).toBe(true);
    expect(parts.map((part) => part.text).join(" ")).toBe("Một đoạn rất dài chứa tiếng Việt 😀 và số 123.");
  });
  it("prefers sentence boundaries without dropping text or splitting decimal numbers", () => {
    const text = "Một câu ngắn. Đây là câu tiếp theo, có giá trị 3.14 và nội dung kết thúc.";
    const parts = splitTtsEntries([{ element_id: "e1", text }], 25);
    expect(parts[0]?.text).toBe("Một câu ngắn."); expect(parts.map(p => p.text).join(" ")).toBe(text);
    expect(parts.every(p => p.text.length <= 25 && p.element_id === "e1")).toBe(true);
  });
  it("holds the parent deletion lock until finalization even when no Audio exists", async () => {
    const f = audioFixture();
    const finalize = await f.service.prepareDocumentDeletion(f.document.id, admin);
    await expect(f.service.generate(f.document.id, admin, {})).rejects.toMatchObject({ statusCode: 409 });
    expect(f.provider.synthesize).not.toHaveBeenCalled();
    await finalize?.();
    expect(await f.repo.find(f.document.id)).toBeNull();
    await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    expect((await f.repo.find(f.document.id))?.status).toBe("READY");
  });
  it("keeps old audio playable during regeneration, after failure and after a new version succeeds", async () => {
    const f = audioFixture();
    const old = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    let release!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    f.provider.synthesize.mockImplementationOnce(async () => { await wait; throw new Error("provider failure"); });
    await f.service.generate(f.document.id, admin, { regenerate: true });
    await expect(f.service.removeVersion(f.document.id, old.id, admin)).rejects.toMatchObject({ statusCode: 409 });
    expect((await f.service.status(f.document.id, admin)).versions.map((version) => version.id)).toEqual([old.id]);
    await expect(f.service.section(f.document.id, old.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    expect((await f.service.sharedAudio(f.document.id, 1, f.document.title))?.id).toBe(old.id);
    release(); await f.service.drain();
    expect((await f.service.status(f.document.id, user)).audio?.id).toBe(old.id);
    expect(f.storage.delete).not.toHaveBeenCalled();
    const newest = await f.service.generate(f.document.id, admin, { regenerate: true }); await f.service.drain();
    expect((await f.service.status(f.document.id, admin)).versions.map((version) => version.id)).toEqual([newest.id, old.id]);
    await expect(f.service.section(f.document.id, old.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    expect((await f.service.sharedAudio(f.document.id, 1))?.id).toBe(newest.id);
    await expect(f.service.sharedSection(f.document.id, 1, old.id, 0)).rejects.toMatchObject({ statusCode: 404 });
  });
  it("deletes only the selected version and restores the previous version when the newest is deleted", async () => {
    const f = audioFixture();
    const old = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const next = await f.service.generate(f.document.id, admin, { regenerate: true }); await f.service.drain();
    await expect(f.service.removeVersion(f.document.id, old.id, user)).rejects.toMatchObject({ statusCode: 403 });
    await f.service.removeVersion(f.document.id, next.id, admin);
    expect((await f.service.status(f.document.id, admin)).versions.map((version) => version.id)).toEqual([old.id]);
    expect((await f.service.sharedAudio(f.document.id, 1))?.id).toBe(old.id);
    expect(f.files.size).toBe(2);
    await expect(f.service.section(f.document.id, next.id, 0, user)).rejects.toMatchObject({ statusCode: 404 });
    await expect(f.service.removeVersion(f.document.id, next.id, admin)).rejects.toMatchObject({ statusCode: 404 });
    await f.service.removeVersion(f.document.id, old.id, admin);
    expect(f.files.size).toBe(0); expect(await f.repo.find(f.document.id)).toBeNull();
  });
  it("deleting an older version leaves the latest playlist and its ID intact", async () => {
    const f = audioFixture();
    const old = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const next = await f.service.generate(f.document.id, admin, { regenerate: true }); await f.service.drain();
    await f.service.removeVersion(f.document.id, old.id, admin);
    expect((await f.service.status(f.document.id, user)).audio?.id).toBe(next.id);
    expect(f.files.size).toBe(2);
    await expect(f.service.section(f.document.id, next.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
  });
  it("rejects additional versions at the configured limit without deleting any existing file", async () => {
    const f = audioFixture();
    const service = new DocumentAudioService(f.repo, f.documents, f.processing, f.storage, f.provider, { maxInputChars: 100, maxSections: 50, maxAudioBytes: 100, leaseMs: 10000, maxVersions: 1 });
    await service.generate(f.document.id, admin, {}); await service.drain();
    await expect(service.generate(f.document.id, admin, { regenerate: true })).rejects.toMatchObject({ statusCode: 409 });
    expect(f.storage.delete).not.toHaveBeenCalled(); expect(f.files.size).toBe(2);
  });
  it("retries a failed version deletion without damaging the other saved version", async () => {
    const f = audioFixture();
    const old = await f.service.generate(f.document.id, admin, {}); await f.service.drain();
    const next = await f.service.generate(f.document.id, admin, { regenerate: true }); await f.service.drain();
    f.storage.delete.mockRejectedValueOnce(new Error("storage error"));
    await expect(f.service.removeVersion(f.document.id, old.id, admin)).rejects.toMatchObject({ statusCode: 503 });
    await expect(f.service.section(f.document.id, next.id, 0, user)).resolves.toMatchObject({ contentType: "audio/mpeg" });
    await f.service.removeVersion(f.document.id, old.id, admin);
    expect((await f.service.status(f.document.id, user)).audio?.id).toBe(next.id);
    expect(f.files.size).toBe(2);
  });
});
