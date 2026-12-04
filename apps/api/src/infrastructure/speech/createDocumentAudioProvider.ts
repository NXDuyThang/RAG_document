import type { Environment } from "../../config/env";
import { VieNeuSpeechProvider } from "../vieneu/VieNeuSpeechProvider";
import { AudioSpeechProvider } from "./AudioSpeechProvider";

type Config = Pick<Environment, "VIENEU_TTS_ENABLED" | "VIENEU_PYTHON" | "VIENEU_SCRIPT" | "VIENEU_MODEL_DIR" | "VIENEU_MODEL_ID" | "VIENEU_VOICE_ID" | "VIENEU_VOICE_NAME" | "VIENEU_PRESET" | "VIENEU_THREADS" | "VIENEU_STEPS" | "VIENEU_TIMEOUT_MS" | "DOCUMENT_AUDIO_MAX_INPUT_CHARS" | "DOCUMENT_AUDIO_MAX_BYTES">;

/** VieNeu is the only generation engine; saved files never depend on this factory. */
export function createDocumentAudioProvider(config: Config): AudioSpeechProvider | undefined {
  if (!config.VIENEU_TTS_ENABLED) return undefined;
  const provider = new VieNeuSpeechProvider({ python: config.VIENEU_PYTHON, script: config.VIENEU_SCRIPT, modelDir: config.VIENEU_MODEL_DIR, modelId: config.VIENEU_MODEL_ID, voiceId: config.VIENEU_VOICE_ID, voiceName: config.VIENEU_VOICE_NAME, preset: config.VIENEU_PRESET, threads: config.VIENEU_THREADS, steps: config.VIENEU_STEPS, timeoutMs: config.VIENEU_TIMEOUT_MS, maxInputChars: config.DOCUMENT_AUDIO_MAX_INPUT_CHARS, maxOutputBytes: config.DOCUMENT_AUDIO_MAX_BYTES });
  return new AudioSpeechProvider([{ id: "vieneu", name: "VieNeu Nano CPU", provider }]);
}
