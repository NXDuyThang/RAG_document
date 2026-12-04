import { createDocumentAudioProvider } from "../../src/infrastructure/speech/createDocumentAudioProvider";
import { VieNeuSpeechProvider } from "../../src/infrastructure/vieneu/VieNeuSpeechProvider";

const config = { VIENEU_TTS_ENABLED: true, VIENEU_PYTHON: "/local/python", VIENEU_SCRIPT: "/local/runner.py", VIENEU_MODEL_DIR: "/local/model", VIENEU_MODEL_ID: "local-model-revision", VIENEU_VOICE_ID: "vi-nano", VIENEU_VOICE_NAME: "Local voice", VIENEU_PRESET: "Local preset", VIENEU_THREADS: 4, VIENEU_STEPS: 8, VIENEU_TIMEOUT_MS: 120000, DOCUMENT_AUDIO_MAX_INPUT_CHARS: 1800, DOCUMENT_AUDIO_MAX_BYTES: 100000 };

afterEach(() => jest.restoreAllMocks());

test("disabled VieNeu never enables retired engines through legacy flags", () => {
  const fetch = jest.spyOn(global, "fetch");
  expect(createDocumentAudioProvider({ ...config, VIENEU_TTS_ENABLED: false, ...{ ELEVENLABS_TTS_ENABLED: true, TTS_ENABLED: true } })).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
});

test("catalogue contains only the configured VieNeu voice without loading an engine", () => {
  const synthesize = jest.spyOn(VieNeuSpeechProvider.prototype, "synthesize");
  const fetch = jest.spyOn(global, "fetch");
  const provider = createDocumentAudioProvider(config)!;
  expect(provider.voiceId).toBe("vieneu__vi-nano");
  expect(provider.voices).toEqual([{ id: "vieneu__vi-nano", name: "VieNeu Nano CPU · Local voice" }]);
  expect(synthesize).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
});

test.each(["elevenlabs__remote", "piper__other", "unknown"])("rejects retired or unknown generation voice %s", voice => {
  const synthesize = jest.spyOn(VieNeuSpeechProvider.prototype, "synthesize");
  expect(() => createDocumentAudioProvider(config)!.synthesize("Synthetic text", voice)).toThrow();
  expect(synthesize).not.toHaveBeenCalled();
});

test("VieNeu failures propagate without any external fallback", async () => {
  const synthesize = jest.spyOn(VieNeuSpeechProvider.prototype, "synthesize").mockRejectedValue(new Error("Synthetic local failure"));
  const fetch = jest.spyOn(global, "fetch");
  await expect(createDocumentAudioProvider(config)!.synthesize("Synthetic text", "vieneu__vi-nano")).rejects.toThrow("Synthetic local failure");
  expect(synthesize).toHaveBeenCalledWith("Synthetic text", "vi-nano");
  expect(fetch).not.toHaveBeenCalled();
});
