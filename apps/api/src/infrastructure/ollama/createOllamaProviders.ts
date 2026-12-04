import type { Environment } from "../../config/env";
import { OllamaEmbeddingProvider } from "./EmbeddingProvider";
import { OllamaLlmProvider } from "./LlmProvider";

/** Embedding and completion runtime, including Summary and RAG. */
export function createOllamaProviders(config: Environment) {
  return {
    embeddings: new OllamaEmbeddingProvider(config.OLLAMA_BASE_URL, config.OLLAMA_EMBEDDING_MODEL, config.OLLAMA_TIMEOUT_MS, 3, config.OLLAMA_QUERY_PREFIX),
    documentEmbeddings: new OllamaEmbeddingProvider(config.OLLAMA_BASE_URL, config.OLLAMA_EMBEDDING_MODEL, config.OLLAMA_TIMEOUT_MS, 3, config.OLLAMA_DOCUMENT_PREFIX),
    llm: new OllamaLlmProvider(config.OLLAMA_BASE_URL, config.OLLAMA_CHAT_MODEL, 3, config.OLLAMA_CONTEXT_LENGTH, { numThreads: config.OLLAMA_CHAT_NUM_THREADS, gpuLayers: Number(config.OLLAMA_CHAT_GPU_LAYERS), keepAliveSeconds: config.OLLAMA_CHAT_KEEP_ALIVE_SECONDS }),
  };
}
