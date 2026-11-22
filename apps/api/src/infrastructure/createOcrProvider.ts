import type { Environment } from "../config/env";
import { GeminiOcrProvider } from "./gemini/GeminiOcrProvider";
import { OllamaOcrProvider, type OcrProvider } from "./ollama/OcrProvider";

export function createOcrProvider(config: Environment): OcrProvider | undefined {
  if (!config.OCR_ENABLED) return undefined;
  if (config.OCR_PROVIDER === "gemini") {
    return new GeminiOcrProvider(
      config.GEMINI_API_BASE_URL, config.GEMINI_API_KEY.trim(), config.GEMINI_OCR_MODEL.trim(),
      config.OCR_TIMEOUT_MS, config.OCR_MAX_IMAGE_BYTES, 2, config.OCR_MAX_CONCURRENT_REQUESTS,
    );
  }
  return new OllamaOcrProvider(
    config.OLLAMA_BASE_URL, config.OLLAMA_OCR_MODEL, config.OCR_TIMEOUT_MS, 2, config.OCR_MAX_IMAGE_BYTES,
    config.OCR_CONTEXT_LENGTH || config.OLLAMA_CONTEXT_LENGTH,
    {
      concurrency: config.OCR_MAX_CONCURRENT_REQUESTS,
      numThreads: config.OCR_NUM_THREADS,
      gpuLayers: Number(config.OCR_GPU_LAYERS),
      keepAliveSeconds: config.OCR_KEEP_ALIVE_SECONDS,
    },
  );
}
