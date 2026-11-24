import { performance } from "perf_hooks";
import type { RagProgressStage } from "@document-rag/contracts";
import type { LlmMetrics } from "../../infrastructure/ollama/LlmProvider";

export class RagTrace {
  private readonly started: number;
  private readonly durations: Record<string, number> = {};
  private route = "direct";
  constructor(private readonly notify?: (stage: RagProgressStage) => void, private readonly requestId?: string, private readonly clock = () => performance.now()) { this.started = clock(); }
  selectRoute(route: "direct" | "agent" | "conversation") { this.route = route; }
  progress(stage: RagProgressStage) { try { this.notify?.(stage); } catch { /* A closed progress consumer cannot change the answer workflow. */ } }
  async measure<T>(name: string, operation: () => Promise<T>): Promise<T> {
    const started = this.clock();
    try { return await operation(); }
    finally { this.durations[name] = (this.durations[name] ?? 0) + this.clock() - started; }
  }
  modelMetrics = (metrics: LlmMetrics) => {
    for (const key of ["ollama_load_ms", "ollama_prompt_ms", "ollama_generate_ms"] as const) {
      const value = metrics[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) this.durations[key] = (this.durations[key] ?? 0) + value;
    }
  };
  report() {
    return { event: "rag_timing", route: this.route, ...(this.requestId ? { request_id: this.requestId } : {}), total_ms: Math.round(this.clock() - this.started),
      ...Object.fromEntries(Object.entries(this.durations).map(([key, value]) => [key, Math.round(value)])) };
  }
}
