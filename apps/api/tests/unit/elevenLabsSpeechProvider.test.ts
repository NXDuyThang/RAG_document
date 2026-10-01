import { ElevenLabsSpeechProvider } from "../../src/infrastructure/elevenlabs/ElevenLabsSpeechProvider";

describe("ElevenLabsSpeechProvider", () => {
  const alignment = { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [0.2] };
  it("requests the fixed model, voice and pronunciation dictionary without exposing the key in the URL", async () => {
    const request = jest.fn<Promise<Response>, [URL | RequestInfo, RequestInit?]>(async () => new Response(JSON.stringify({ audio_base64: "WA==", alignment }), { status: 200, headers: { "content-type": "application/json" } }));
    const provider = new ElevenLabsSpeechProvider({ apiBaseUrl: "https://api.elevenlabs.io/", apiKey: "secret-key", voiceId: "voice-1", voices: [{ id: "voice-1", name: "Giọng một" }, { id: "voice-2", name: "Giọng hai" }], model: "eleven_v4", outputFormat: "mp3_44100_128", timeoutMs: 1000, pronunciationDictionaryId: "dictionary-1", pronunciationDictionaryVersionId: "version-1" }, request as typeof fetch);
    await expect(provider.synthesize("Xin chào AI")).resolves.toEqual({ audioBase64: "WA==", alignment, contentType: "audio/mpeg" });
    const [url, init] = request.mock.calls[0]!;
    expect(String(url)).toContain("/voice-1/with-timestamps");
    expect(String(url)).not.toContain("secret-key");
    expect(init?.headers).toEqual(expect.objectContaining({ "xi-api-key": "secret-key" }));
    expect(JSON.parse(String(init?.body))).toEqual(expect.objectContaining({ model_id: "eleven_v4", language_code: "vi", apply_text_normalization: "on", pronunciation_dictionary_locators: [{ pronunciation_dictionary_id: "dictionary-1", version_id: "version-1" }] }));
    await provider.synthesize("Xin chào", "voice-2");
    expect(String(request.mock.calls[1]![0])).toContain("/voice-2/with-timestamps");
  });

  it("returns a safe dependency error for upstream failures and malformed payloads", async () => {
    const options = { apiBaseUrl: "https://api.elevenlabs.io/", apiKey: "secret", voiceId: "voice", voices: [{ id: "voice", name: "Mặc định" }], model: "eleven_v4", outputFormat: "mp3_44100_128", timeoutMs: 1000 };
    const failed = new ElevenLabsSpeechProvider(options, jest.fn(async () => new Response("failure", { status: 500 })) as typeof fetch);
    await expect(failed.synthesize("text")).rejects.toMatchObject({ code: "DEPENDENCY_UNAVAILABLE", statusCode: 503 });
    const malformed = new ElevenLabsSpeechProvider(options, jest.fn(async () => new Response(JSON.stringify({ audio_base64: "not base64", alignment }), { status: 200 })) as typeof fetch);
    await expect(malformed.synthesize("text")).rejects.toMatchObject({ code: "DEPENDENCY_UNAVAILABLE", statusCode: 503 });
  });
});
