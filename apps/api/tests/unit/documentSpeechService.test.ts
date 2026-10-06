import { DocumentSpeechService } from "../../src/domain/documents/DocumentSpeechService";
import type { UserRecord } from "../../src/domain/auth/types";
import type { DocumentRecord } from "../../src/domain/documents/types";
import type { DocumentService } from "../../src/domain/documents/DocumentService";
import type { ProcessingRepository } from "../../src/domain/processing/types";
import type { SpeechProvider } from "../../src/infrastructure/elevenlabs/SpeechProvider";

describe("DocumentSpeechService", () => {
  const actor = { id: "user", role: "USER" } as UserRecord;
  const document = { id: "doc", status: "READY", content_revision: 2 } as DocumentRecord;
  const result = { audioBase64: "WA==", contentType: "audio/mpeg", alignment: { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [0.1] } };
  function fixture(rawText: string | null = "Nội dung AI của tài liệu") {
    const documents = { get: jest.fn(async () => document) } as unknown as DocumentService;
    const processing = { getRawText: jest.fn(async () => rawText), getStructuredDocument: jest.fn(async () => null) } as unknown as ProcessingRepository;
    const provider = { model: "eleven_v4", voiceId: "voice-fixed", voices: [{ id: "voice-fixed", name: "Mặc định" }, { id: "voice-new", name: "Giọng mới" }], synthesize: jest.fn(async () => result) } satisfies SpeechProvider;
    return { service: new DocumentSpeechService(documents, processing, provider, 100, 2), documents, processing, provider };
  }

  it("checks document access, synthesizes an authorized source segment and caches duplicate requests", async () => {
    const { service, documents, provider } = fixture();
    await expect(service.synthesize("doc", "Nội dung AI", actor)).resolves.toEqual({ ...result, model: "eleven_v4", voiceId: "voice-fixed" });
    await service.synthesize("doc", "Nội dung AI", actor);
    expect(documents.get).toHaveBeenCalledWith("doc", actor);
    expect(provider.synthesize).toHaveBeenCalledTimes(1);
  });

  it("uses an allowed selected voice and rejects an unconfigured voice", async () => {
    const { service, provider } = fixture();
    await expect(service.synthesize("doc", "Nội dung AI", actor, "voice-new")).resolves.toMatchObject({ voiceId: "voice-new" });
    expect(provider.synthesize).toHaveBeenCalledWith("Nội dung AI", "voice-new");
    await expect(service.synthesize("doc", "Nội dung AI", actor, "voice-unknown")).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
  });

  it("accepts a canonical structured table row used by the audio transcript", async () => {
    const { service, processing, provider } = fixture("Văn bản thô không chứa hàng đã chuẩn hóa");
    (processing.getStructuredDocument as jest.Mock).mockResolvedValue({ pages: [{ elements: [{ type: "table", normalized_rows: [{ cells: [{ text: "Mã 01" }, { text: "Phòng Nhân sự" }] }] }] }] });
    await service.synthesize("doc", "Mã 01 — Phòng Nhân sự", actor);
    expect(provider.synthesize).toHaveBeenCalledWith("Mã 01 — Phòng Nhân sự", "voice-fixed");
  });

  it("accepts a standalone list marker joined with the following structured line", async () => {
    const { service, processing, provider } = fixture("Nội dung thô cũ");
    (processing.getStructuredDocument as jest.Mock).mockResolvedValue({ pages: [{ elements: [{ text: "a)" }, { text: "API được sử dụng" }] }] });
    await service.synthesize("doc", "a) API được sử dụng", actor);
    expect(provider.synthesize).toHaveBeenCalledWith("a) API được sử dụng", "voice-fixed");
  });

  it("deduplicates concurrent retries for the same document revision and segment", async () => {
    const { service, provider } = fixture();
    await Promise.all([service.synthesize("doc", "Nội dung AI", actor), service.synthesize("doc", "Nội dung AI", actor)]);
    expect(provider.synthesize).toHaveBeenCalledTimes(1);
  });

  it("rejects stale raw text when canonical content exists", async () => {
    const { service, processing, provider } = fixture("Nội dung đã xóa");
    (processing.getStructuredDocument as jest.Mock).mockResolvedValue({ pages: [{ elements: [{ type: "paragraph", text: "Nội dung hiện tại" }] }] });
    await expect(service.synthesize("doc", "Nội dung đã xóa", actor)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(provider.synthesize).not.toHaveBeenCalled();
  });

  it("does not read raw table rows or technical metadata over normalized content", async () => {
    const { service, processing, provider } = fixture();
    (processing.getStructuredDocument as jest.Mock).mockResolvedValue({ content_hash: "secret-hash", pages: [{ elements: [{ type: "table", text: "Bảng thô", rows: [["Hàng cũ"]], normalized_rows: [{ cells: [{ text: "Hàng mới" }] }] }] }] });
    for (const text of ["Hàng cũ", "Bảng thô", "secret-hash"]) {
      await expect(service.synthesize("doc", text, actor)).rejects.toMatchObject({ code: "CONFLICT" });
    }
    await service.synthesize("doc", "Hàng mới", actor);
    expect(provider.synthesize).toHaveBeenCalledTimes(1);
  });

  it("rejects text outside the authorized document and documents without readable content", async () => {
    await expect(fixture().service.synthesize("doc", "Nội dung tài liệu khác", actor)).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
    await expect(fixture(null).service.synthesize("doc", "Nội dung AI", actor)).rejects.toMatchObject({ code: "DEPENDENCY_UNAVAILABLE", statusCode: 503 });
  });

  it("propagates hidden-resource access failures without calling ElevenLabs", async () => {
    const { service, documents, provider } = fixture();
    (documents.get as jest.Mock).mockRejectedValueOnce(Object.assign(new Error("hidden"), { code: "NOT_FOUND", statusCode: 404 }));
    await expect(service.synthesize("hidden", "Nội dung AI", actor)).rejects.toMatchObject({ code: "NOT_FOUND", statusCode: 404 });
    expect(provider.synthesize).not.toHaveBeenCalled();
  });
});
