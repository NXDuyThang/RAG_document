import { createDocumentAudioProvider } from "../../src/infrastructure/speech/createDocumentAudioProvider";
import { VieNeuSpeechProvider } from "../../src/infrastructure/vieneu/VieNeuSpeechProvider";

const config = { VIENEU_TTS_ENABLED: true, VIENEU_PYTHON: "/local/python", VIENEU_SCRIPT: "/local/runner.py", VIENEU_MODEL_DIR: "/local/model", VIENEU_MODEL_ID: "local-model-revision", VIENEU_VOICE_ID: "vi-nano", VIENEU_VOICE_NAME: "Local voice", VIENEU_PRESET: "Local preset", VIENEU_THREADS: 4, VIENEU_STEPS: 8, VIENEU_TIMEOUT_MS: 300000, VIENEU_SEED: 42, VIENEU_KEEP_ALIVE_MS: 30000, VIENEU_MAX_ATTEMPTS: 2, VIENEU_MAX_QUEUE: 4, VIENEU_QUEUE_TIMEOUT_MS: 900000, VIENEU_MAX_OUTPUT_BYTES: 16777216, DOCUMENT_AUDIO_MAX_INPUT_CHARS: 900, DOCUMENT_AUDIO_MAX_BYTES: 100000 };

afterEach(() => jest.restoreAllMocks());

test("disabled VieNeu never enables retired engines through legacy flags", () => {
  const fetch = jest.spyOn(global, "fetch");
  expect(createDocumentAudioProvider({ ...config, VIENEU_TTS_ENABLED: false, ...{ ELEVENLABS_TTS_ENABLED: true, TTS_ENABLED: true } })).toBeUndefined();
  expect(fetch).not.toHaveBeenCalled();
});

test("catalogue offers Nano presets and preserves the configured default without loading an engine", () => {
  const synthesize = jest.spyOn(VieNeuSpeechProvider.prototype, "synthesize");
  const fetch = jest.spyOn(global, "fetch");
  const provider = createDocumentAudioProvider({ ...config, VIENEU_PRESET: "Minh Quân" })!;
  expect(provider.voiceId).toBe("vieneu__vi-nano");
  expect(provider.voices).toHaveLength(11);
  expect(provider.voices).toContainEqual({ id: "vieneu__mai-anh", name: "VieNeu Nano CPU · Mai Anh" });
  expect(provider.voices.some(voice => voice.id === "vieneu__minh-quan")).toBe(false);
  expect(synthesize).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
});

test("configured CUDA adds separate Turbo voices and preserves the CPU default", async () => {
  const synthesize = jest.spyOn(VieNeuSpeechProvider.prototype, "synthesize").mockResolvedValue({ audioBase64: "", contentType: "audio/wav", durationSeconds: 1, alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } });
  const provider = createDocumentAudioProvider({ ...config, VIENEU_GPU_PYTHON: "/cuda/python", VIENEU_GPU_MODEL_DIR: "/local/turbo", VIENEU_GPU_MODEL_ID: "turbo-revision" })!;
  expect(provider.voiceId).toBe("vieneu__vi-nano");
  expect(provider.voices).toContainEqual({ id: "vieneu__gpu__mai-anh", name: "VieNeu Turbo GPU · Mai Anh" });
  await provider.synthesize("Synthetic text", "vieneu__gpu__mai-anh");
  expect(synthesize).toHaveBeenCalledWith("Synthetic text", "mai-anh", undefined);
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
  expect(synthesize).toHaveBeenCalledWith("Synthetic text", "vi-nano", undefined);
  expect(fetch).not.toHaveBeenCalled();
});
