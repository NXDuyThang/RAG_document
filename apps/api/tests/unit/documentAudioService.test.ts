import { DocumentAudioService } from "../../src/domain/documentAudio/DocumentAudioService";
import { InMemoryDocumentAudio } from "../helpers/inMemoryDocumentAudio";
import type { DocumentService } from "../../src/domain/documents/DocumentService";
import type { ProcessingRepository, StructuredDocument } from "../../src/domain/processing/types";
import type { UserRecord } from "../../src/domain/auth/types";
import { NotFoundError } from "../../src/common/errors/AppError";
import { splitTtsEntries } from "../../src/domain/documents/TtsNormalizer";
import { ElevenLabsSpeechError } from "../../src/infrastructure/elevenlabs/ElevenLabsSpeechProvider";

const admin = { id: "64a000000000000000000001", role: "ADMIN" } as UserRecord;
const user = { ...admin, role: "USER" } as UserRecord;
export function audioFixture() {
  const document = { id: "64d000000000000000000001", title: "Tài liệu", status: "READY", content_revision: 1 };
  const structured: StructuredDocument = { documentId: document.id, type: "structured_document", parserVersion: "2", revision: 1, pages: [{ pageNumber: 1, width: 100, height: 100, elements: [{ id: "p1-e1", type: "paragraph", order: 0, text: "Nội dung hiện tại." }] }] };
  const documents = { get: jest.fn(async () => document) } as unknown as DocumentService;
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
    expect(f.provider.synthesize).toHaveBeenLastCalledWith("Nội dung hiện tại.", "male");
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
  it("splits long canonical text within the provider limit without losing Unicode or element ids", () => {
    const parts = splitTtsEntries([{ element_id: "e1", text: "Một đoạn rất dài chứa tiếng Việt 😀 và số 123." }], 12);
    expect(parts.every((part) => part.text.length <= 12 && part.element_id === "e1")).toBe(true);
    expect(parts.map((part) => part.text).join(" ")).toBe("Một đoạn rất dài chứa tiếng Việt 😀 và số 123.");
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
