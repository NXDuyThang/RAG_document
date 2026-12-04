import type { Environment } from "../config/env";
import { GeminiOcrProvider } from "./gemini/GeminiOcrProvider";
import { OllamaOcrProvider, type OcrProvider } from "./ollama/OcrProvider";
import { TesseractOcrProvider } from "./tesseract/TesseractOcrProvider";

export function createOcrProvider(config: Environment): OcrProvider | undefined {
  if (!config.OCR_ENABLED) return undefined;
  if (config.OCR_PROVIDER === "tesseract") {
    return new TesseractOcrProvider({
      executable: config.TESSERACT_EXECUTABLE.trim(), languages: config.TESSERACT_LANGUAGES,
      dataPath: config.TESSERACT_DATA_PATH.trim() || undefined, pageSegmentation: config.TESSERACT_PSM,
      threads: config.TESSERACT_THREADS, concurrency: config.OCR_MAX_CONCURRENT_REQUESTS,
      timeoutMs: config.OCR_TIMEOUT_MS, maxImageBytes: config.OCR_MAX_IMAGE_BYTES, maxOutputBytes: config.TESSERACT_MAX_OUTPUT_BYTES,
    });
  }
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
