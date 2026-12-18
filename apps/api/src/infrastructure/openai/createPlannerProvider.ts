import type { Environment } from "../../config/env";
import type { LlmProvider } from "../ollama/LlmProvider";
import { OpenAiPlannerProvider } from "./OpenAiPlannerProvider";

export interface PlannerProviderSelection {
  llm: LlmProvider;
  provider: "ollama" | "openai";
  model: string;
  timeoutMs: number;
  maxOutputTokens: number;
  includeHistoryAnswers: boolean;
}
export function createPlannerProvider(config: Environment, ollama: LlmProvider): PlannerProviderSelection {
  const remote = config.RAG_PLANNER_PROVIDER === "openai" || (config.RAG_PLANNER_PROVIDER === "auto" && Boolean(config.OPENAI_API_KEY.trim()));
  return remote ? {
    llm: new OpenAiPlannerProvider(config.OPENAI_API_KEY.trim(), config.OPENAI_PLANNER_MODEL),
    provider: "openai", model: config.OPENAI_PLANNER_MODEL,
    timeoutMs: config.OPENAI_PLANNER_TIMEOUT_MS, maxOutputTokens: config.OPENAI_PLANNER_MAX_OUTPUT_TOKENS, includeHistoryAnswers: config.RAG_PLANNER_INCLUDE_HISTORY_ANSWERS !== false,
  } : {
    llm: ollama, provider: "ollama", model: config.OLLAMA_CHAT_MODEL,
    timeoutMs: config.RAG_PLANNER_TIMEOUT_MS, maxOutputTokens: config.RAG_PLANNER_MAX_OUTPUT_TOKENS, includeHistoryAnswers: config.RAG_PLANNER_INCLUDE_HISTORY_ANSWERS !== false,
  };
}
