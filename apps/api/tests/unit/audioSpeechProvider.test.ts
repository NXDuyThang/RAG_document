import { AudioSpeechProvider } from "../../src/infrastructure/speech/AudioSpeechProvider";
import type { SpeechProvider } from "../../src/infrastructure/elevenlabs/SpeechProvider";

function provider(model: string): SpeechProvider {
  return { model, voiceId: "same", voices: [{ id: "same", name: "Tiếng Việt" }], synthesize: jest.fn().mockResolvedValue({ audioBase64: "WA==", contentType: "audio/mpeg", alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } }) };
}

describe("AudioSpeechProvider", () => {
  it("closes a shared engine once even when several voices route to it", async () => {
    const local = { ...provider("nano"), voices: [{ id: "a", name: "A" }, { id: "b", name: "B" }], close: jest.fn(async () => undefined) };
    await new AudioSpeechProvider([{ id: "vieneu", name: "CPU", provider: local }]).close();
    expect(local.close).toHaveBeenCalledTimes(1); expect(local.synthesize).not.toHaveBeenCalled();
  });
  it("routes VieNeu explicitly and never falls back to ElevenLabs after CPU failure", async () => {
    const local = provider("nano"); const external = provider("eleven");
    const audio = new AudioSpeechProvider([{ id: "vieneu", name: "VieNeu CPU", provider: local }, { id: "elevenlabs", name: "ElevenLabs", provider: external }]);
    await audio.synthesize("Xin chào", "vieneu__same");
    expect(local.synthesize).toHaveBeenCalledWith("Xin chào", "same", undefined);
    (local.synthesize as jest.Mock).mockRejectedValue(new Error("CPU failed"));
    await expect(audio.synthesize("text", "vieneu__same")).rejects.toThrow("CPU failed");
    expect(external.synthesize).not.toHaveBeenCalled();
  });
  it("routes namespaced voices to the selected engine using its original voice ID", async () => {
    const local = provider("piper"); const external = provider("eleven");
    const audio = new AudioSpeechProvider([{ id: "piper", name: "Piper", provider: local }, { id: "elevenlabs", name: "ElevenLabs", provider: external }]);
    expect(audio.voices.map((voice) => voice.id)).toEqual(["piper__same", "elevenlabs__same"]);
    await audio.synthesize("Xin chào", "elevenlabs__same");
    expect(external.synthesize).toHaveBeenCalledWith("Xin chào", "same", undefined);
    expect(local.synthesize).not.toHaveBeenCalled();
    await audio.synthesize("Mặc định");
    expect(local.synthesize).toHaveBeenCalledWith("Mặc định", "same", undefined);
  });
  it("supports ElevenLabs alone", async () => {
    const external = provider("eleven");
    await new AudioSpeechProvider([{ id: "elevenlabs", name: "ElevenLabs", provider: external }]).synthesize("Xin chào");
    expect(external.synthesize).toHaveBeenCalledWith("Xin chào", "same", undefined);
  });
  it("rejects unknown voices before calling either engine", () => {
    const local = provider("piper");
    const audio = new AudioSpeechProvider([{ id: "piper", name: "Piper", provider: local }]);
    expect(() => audio.synthesize("text", "unknown")).toThrow();
    expect(local.synthesize).not.toHaveBeenCalled();
  });
  it("does not fall back to a paid service after local failure", async () => {
    const local = provider("piper"); const external = provider("eleven");
    (local.synthesize as jest.Mock).mockRejectedValue(new Error("failed"));
    const audio = new AudioSpeechProvider([{ id: "piper", name: "Piper", provider: local }, { id: "elevenlabs", name: "ElevenLabs", provider: external }]);
    await expect(audio.synthesize("text")).rejects.toThrow("failed");
    expect(external.synthesize).not.toHaveBeenCalled();
  });
  it("rejects duplicate and empty catalogues", () => {
    const entry = { id: "piper", name: "Piper", provider: provider("piper") };
    expect(() => new AudioSpeechProvider([])).toThrow();
    expect(() => new AudioSpeechProvider([entry, entry])).toThrow();
  });
  it("changes cache identity when the configured model changes", () => {
    const create = (model: string) => new AudioSpeechProvider([{ id: "elevenlabs", name: "ElevenLabs", provider: provider(model) }]);
    expect(create("v1").model).not.toBe(create("v2").model);
  });
});
