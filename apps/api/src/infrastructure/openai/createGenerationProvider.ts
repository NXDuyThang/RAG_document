import type { Environment } from "../../config/env";
import type { LlmProvider } from "../ollama/LlmProvider";
import { OpenAiLlmProvider } from "./OpenAiLlmProvider";

export interface GenerationProviderSelection {
  llm: LlmProvider; provider: "ollama" | "openai"; model: string; timeoutMs: number; maxOutputTokens: number;
}
export function createGenerationProvider(config: Environment, ollama: LlmProvider, purpose: "rag" | "summary" = "rag"): GenerationProviderSelection {
  const remote = (purpose === "summary" ? config.AI_SUMMARY_PROVIDER : config.RAG_LLM_PROVIDER) === "openai";
  return {
    llm: remote ? new OpenAiLlmProvider(config.OPENAI_API_KEY.trim(), config.OPENAI_CHAT_MODEL, config.OPENAI_CHAT_MAX_OUTPUT_TOKENS, config.OPENAI_TOOL_REASONING_EFFORT) : ollama,
    provider: remote ? "openai" : "ollama", model: remote ? config.OPENAI_CHAT_MODEL : config.OLLAMA_CHAT_MODEL,
    timeoutMs: purpose === "summary" ? config.AI_SUMMARY_TIMEOUT_MS : remote ? config.OPENAI_CHAT_TIMEOUT_MS : config.RAG_LLM_TIMEOUT_MS,
    maxOutputTokens: remote ? config.OPENAI_CHAT_MAX_OUTPUT_TOKENS : config.RAG_MAX_OUTPUT_TOKENS,
  };
}
