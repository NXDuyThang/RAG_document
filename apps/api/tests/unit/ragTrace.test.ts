import { RagTrace } from "../../src/domain/rag/RagTrace";

test("reports remote planner timing separately from local answer generation", () => {
  const trace = new RagTrace();
  trace.selectPlanner("openai", "configured-model");
  trace.plannerMetrics({ openai_request_ms: 123.4, openai_input_tokens: 300, openai_output_tokens: 45 });
  trace.plannerMetrics({ openai_request_ms: NaN, openai_input_tokens: -1, openai_output_tokens: 1.5 });
  trace.modelMetrics({ ollama_generate_ms: 2000, ollama_generated_tokens: 100 });
  expect(trace.report()).toMatchObject({ planner_provider: "openai", planner_model: "configured-model", planner_openai_request_ms: 123, planner_openai_input_tokens: 300, planner_openai_output_tokens: 45, ollama_tokens_per_second: 50 });
  expect(trace.report()).not.toHaveProperty("planner_ollama_generate_ms");
});

test("marks a selected-summary shortcut without inventing planner token metrics", () => {
  const trace = new RagTrace();
  trace.selectInterpretationRoute("selected_document_summary");
  expect(trace.report()).toMatchObject({ interpretation_route: "selected_document_summary", route: "direct" });
  expect(trace.report()).not.toHaveProperty("planner_ollama_generated_tokens");
});

test("measures independent stages including failures and accumulates model work without content", async () => {
  let now = 0;
  const notify = jest.fn(); const trace = new RagTrace(notify, "request-1", () => now);
  trace.progress("finding");
  await trace.measure("embedding_ms", async () => { now += 12; });
  await expect(trace.measure("model_ms", async () => { now += 80; throw new Error("PRIVATE MODEL CONTENT"); })).rejects.toThrow();
  trace.modelMetrics({ ollama_load_ms: 3, ollama_generate_ms: 70 });
  trace.modelMetrics({ ollama_generate_ms: 5, ollama_prompt_ms: NaN });
  expect(trace.report()).toEqual({ event: "rag_timing", route: "direct", request_id: "request-1", total_ms: 92, embedding_ms: 12, model_ms: 80, ollama_load_ms: 3, ollama_generate_ms: 75 });
  expect(JSON.stringify(trace.report())).not.toContain("PRIVATE");
  expect(notify).toHaveBeenCalledWith("finding");
});

test("separates planner counters and uses weighted throughput across generation attempts", () => {
  const trace = new RagTrace();
  trace.plannerMetrics({ ollama_prompt_tokens: 1200, ollama_generated_tokens: 80, ollama_generate_ms: 8000 });
  trace.modelMetrics({ ollama_generated_tokens: 100, ollama_generate_ms: 10000 });
  trace.modelMetrics({ ollama_prompt_tokens: 2000, ollama_generated_tokens: 300, ollama_generate_ms: 10000, ollama_output_limit_hits: 1 });
  expect(trace.report()).toMatchObject({ planner_ollama_prompt_tokens: 1200, planner_ollama_generated_tokens: 80, planner_ollama_tokens_per_second: 10, ollama_generated_tokens: 400, ollama_prompt_tokens: 2000, ollama_tokens_per_second: 20, ollama_output_limit_hits: 1 });
});

test("does not invent throughput when counters or durations are missing/invalid", () => {
  const trace = new RagTrace();
  trace.modelMetrics({ ollama_generated_tokens: NaN, ollama_generate_ms: Infinity });
  trace.plannerMetrics({ ollama_generated_tokens: -1, ollama_prompt_tokens: 1.5, ollama_generate_ms: 0 });
  expect(trace.report()).not.toHaveProperty("ollama_tokens_per_second");
  expect(trace.report()).not.toHaveProperty("planner_ollama_tokens_per_second");
  expect(trace.report()).not.toHaveProperty("planner_ollama_prompt_tokens");
});
