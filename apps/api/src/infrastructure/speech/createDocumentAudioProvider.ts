import type { Environment } from "../../config/env";
import { VieNeuSpeechProvider } from "../vieneu/VieNeuSpeechProvider";
import { AudioSpeechProvider } from "./AudioSpeechProvider";

type Config = Pick<Environment, "VIENEU_TTS_ENABLED" | "VIENEU_PYTHON" | "VIENEU_SCRIPT" | "VIENEU_MODEL_DIR" | "VIENEU_MODEL_ID" | "VIENEU_VOICE_ID" | "VIENEU_VOICE_NAME" | "VIENEU_PRESET" | "VIENEU_THREADS" | "VIENEU_STEPS" | "VIENEU_TIMEOUT_MS" | "VIENEU_SEED" | "VIENEU_MAX_ATTEMPTS" | "VIENEU_MAX_QUEUE" | "VIENEU_QUEUE_TIMEOUT_MS" | "VIENEU_MAX_OUTPUT_BYTES" | "VIENEU_KEEP_ALIVE_MS" | "DOCUMENT_AUDIO_MAX_INPUT_CHARS" | "DOCUMENT_AUDIO_MAX_BYTES">
  & Partial<Pick<Environment, "VIENEU_GPU_PYTHON" | "VIENEU_GPU_MODEL_DIR" | "VIENEU_GPU_MODEL_ID">>;

// Built-in voices shipped by the pinned SDK. IDs stay stable when labels change.
const nanoVoices = [
  { id: "adam", name: "Adam" }, { id: "ai-han", name: "Ái Hân" },
  { id: "my-duyen", name: "Mỹ Duyên" }, { id: "duc-tri", name: "Đức Trí" },
  { id: "huu-quan", name: "Hữu Quân" }, { id: "xuan-tien", name: "Xuân Tiên" },
  { id: "mai-anh", name: "Mai Anh" }, { id: "truc-ly", name: "Trúc Ly" },
  { id: "anh-khoi", name: "Anh Khôi" }, { id: "minh-quan", name: "Minh Quân" },
  { id: "manh-dung", name: "Mạnh Dũng" },
];
const turboVoices = [
  { id: "truc-ly", name: "Trúc Ly" }, { id: "mai-anh", name: "Mai Anh" },
  { id: "thien-minh", name: "Thiện Minh" }, { id: "thuy-dung", name: "Thùy Dung" },
  { id: "my-duyen", name: "Mỹ Duyên" }, { id: "duc-tri", name: "Đức Trí" },
  { id: "ngoc-huyen", name: "Ngọc Huyền" },
] as const;

/** VieNeu is the only generation engine; saved files never depend on this factory. */
export function createDocumentAudioProvider(config: Config): AudioSpeechProvider | undefined {
  if (!config.VIENEU_TTS_ENABLED) return undefined;
  const runtime = {
    script: config.VIENEU_SCRIPT, threads: config.VIENEU_THREADS, steps: config.VIENEU_STEPS, seed: config.VIENEU_SEED,
    maxAttempts: config.VIENEU_MAX_ATTEMPTS, maxQueue: config.VIENEU_MAX_QUEUE, queueTimeoutMs: config.VIENEU_QUEUE_TIMEOUT_MS,
    keepAliveMs: config.VIENEU_KEEP_ALIVE_MS, timeoutMs: config.VIENEU_TIMEOUT_MS,
    maxInputChars: config.DOCUMENT_AUDIO_MAX_INPUT_CHARS,
    maxOutputBytes: Math.min(config.DOCUMENT_AUDIO_MAX_BYTES, config.VIENEU_MAX_OUTPUT_BYTES),
  };
  const cpu = new VieNeuSpeechProvider({
    ...runtime, python: config.VIENEU_PYTHON, modelDir: config.VIENEU_MODEL_DIR, modelId: config.VIENEU_MODEL_ID,
    voiceId: config.VIENEU_VOICE_ID, voiceName: config.VIENEU_VOICE_NAME, preset: config.VIENEU_PRESET,
    additionalVoices: nanoVoices.filter(voice => voice.id !== config.VIENEU_VOICE_ID && voice.name !== config.VIENEU_PRESET),
  });
  const providers = [{ id: "vieneu", name: "VieNeu Nano CPU", provider: cpu }];
  const gpuPython = config.VIENEU_GPU_PYTHON?.trim();
  const gpuModelDir = config.VIENEU_GPU_MODEL_DIR?.trim();
  const gpuModelId = config.VIENEU_GPU_MODEL_ID?.trim();
  if (gpuPython && gpuModelDir && gpuModelId) {
    const [voice, ...additionalVoices] = turboVoices;
    const gpu = new VieNeuSpeechProvider({
      ...runtime, cuda: true, maxAttempts: 1, python: gpuPython, modelDir: gpuModelDir,
      modelId: gpuModelId, voiceId: voice.id, voiceName: voice.name, preset: voice.name, additionalVoices,
    });
    providers.push({ id: "vieneu__gpu", name: "VieNeu Turbo GPU", provider: gpu });
  }
  return new AudioSpeechProvider(providers);
}
