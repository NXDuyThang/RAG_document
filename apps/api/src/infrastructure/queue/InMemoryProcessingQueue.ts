import type { ProcessingJob, ProcessingJobHandler, ProcessingQueue } from "./ProcessingQueue";
export class InMemoryProcessingQueue implements ProcessingQueue {
  private handler?: ProcessingJobHandler; private readonly pending: ProcessingJob[] = []; private readonly active = new Set<string>();
  async enqueue(job: ProcessingJob) { if (this.active.has(job.documentId) || this.pending.some((item) => item.documentId === job.documentId)) return; this.pending.push(job); this.drain(); }
  registerHandler(handler: ProcessingJobHandler) { this.handler = handler; this.drain(); }
  depth() { return this.pending.length + this.active.size; }
  private drain() { if (!this.handler) return; let job = this.pending.shift(); while (job) { const current = job; this.active.add(current.documentId); void this.handler(current).catch(() => undefined).finally(() => { this.active.delete(current.documentId); this.drain(); }); job = this.pending.shift(); } }
}
