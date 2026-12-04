import { performance } from "perf_hooks";
import type { RagProgressStage } from "@document-rag/contracts";
import type { LlmMetrics } from "../../infrastructure/ollama/LlmProvider";

export class RagTrace {
  private readonly started: number;
  private readonly durations: Record<string, number> = {};
  private model?: { llm_provider: string; llm_model: string };
  selectModel(provider: string, model: string) { this.model = { llm_provider: provider, llm_model: model }; }
  private planner?: { planner_provider: "ollama" | "openai"; planner_model: string };
  selectPlanner(provider: "ollama" | "openai", model: string) { this.planner = { planner_provider: provider, planner_model: model }; }
  private route = "direct";
  private interpretationRoute?: "selected_document_summary" | "database_lookup";
  private readonly throughput: Record<string, { tokens: number; ms: number }> = {};
  constructor(private readonly notify?: (stage: RagProgressStage) => void, private readonly requestId?: string, private readonly clock = () => performance.now()) { this.started = clock(); }
  selectRoute(route: "direct" | "agent" | "conversation") { this.route = route; }
  selectInterpretationRoute(route: "selected_document_summary" | "database_lookup") { this.interpretationRoute = route; }
  progress(stage: RagProgressStage) { try { this.notify?.(stage); } catch { /* A closed progress consumer cannot change the answer workflow. */ } }
  async measure<T>(name: string, operation: () => Promise<T>): Promise<T> {
    const started = this.clock();
    try { return await operation(); }
    finally { this.durations[name] = (this.durations[name] ?? 0) + this.clock() - started; }
  }
  modelMetrics = (metrics: LlmMetrics) => { this.collectMetrics(metrics, ""); };
  plannerMetrics = (metrics: LlmMetrics) => { this.collectMetrics(metrics, "planner_"); };
  private collectMetrics(metrics: LlmMetrics, prefix: string) {
    for (const key of ["ollama_load_ms", "ollama_prompt_ms", "ollama_generate_ms", "ollama_prompt_tokens", "ollama_generated_tokens", "ollama_output_limit_hits", "openai_request_ms", "openai_input_tokens", "openai_output_tokens"] as const) {
      const value = metrics[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0 && (key.endsWith("_ms") || Number.isSafeInteger(value))) this.durations[prefix + key] = (this.durations[prefix + key] ?? 0) + value;
    }
    const tokens = metrics.ollama_generated_tokens;
    const ms = metrics.ollama_generate_ms;
    if (typeof tokens === "number" && Number.isSafeInteger(tokens) && tokens >= 0 && typeof ms === "number" && Number.isFinite(ms) && ms > 0) {
      const rate = this.throughput[prefix] ??= { tokens: 0, ms: 0 };
      rate.tokens += tokens; rate.ms += ms;
    }
  }
  report() {
    return { event: "rag_timing", ...this.model, ...this.planner, route: this.route, ...(this.interpretationRoute ? { interpretation_route: this.interpretationRoute } : {}), ...(this.requestId ? { request_id: this.requestId } : {}), total_ms: Math.round(this.clock() - this.started),
      ...Object.fromEntries(Object.entries(this.durations).map(([key, value]) => [key, Math.round(value)])),
      ...Object.fromEntries(Object.entries(this.throughput).map(([prefix, rate]) => [`${prefix}ollama_tokens_per_second`, Math.round(rate.tokens * 1000 / rate.ms * 100) / 100])) };
  }
}
