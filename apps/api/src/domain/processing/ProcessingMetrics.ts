export class ProcessingMetrics {
  private successes = 0; private failures = 0; private readonly processingDurations: number[] = []; private readonly embeddingLatencies: number[] = [];
  recordSuccess(durationMs: number) { this.successes += 1; this.processingDurations.push(durationMs); }
  recordFailure(durationMs: number) { this.failures += 1; this.processingDurations.push(durationMs); }
  recordEmbeddingLatency(durationMs: number) { this.embeddingLatencies.push(durationMs); }
  snapshot(queueDepth: number) { const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0; return { queue_depth: queueDepth, processing_success_count: this.successes, processing_failure_count: this.failures, processing_duration_ms_avg: average(this.processingDurations), embedding_latency_ms_avg: average(this.embeddingLatencies) }; }
}
