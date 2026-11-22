import { RagTrace } from "../../src/domain/rag/RagTrace";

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
