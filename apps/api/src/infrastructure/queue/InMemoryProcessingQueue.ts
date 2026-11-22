import type { ProcessingJob, ProcessingJobHandler, ProcessingQueue } from "./ProcessingQueue";
export class InMemoryProcessingQueue implements ProcessingQueue {
  private handler?: ProcessingJobHandler; private readonly pending: ProcessingJob[] = []; private readonly active = new Set<string>();
  constructor(private readonly concurrency = 1) { if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error("Invalid processing concurrency"); }
  async enqueue(job: ProcessingJob) { if (this.active.has(job.documentId) || this.pending.some((item) => item.documentId === job.documentId)) return; this.pending.push(job); this.drain(); }
  registerHandler(handler: ProcessingJobHandler) { this.handler = handler; this.drain(); }
  depth() { return this.pending.length + this.active.size; }
  private drain() { while (this.handler && this.active.size < this.concurrency && this.pending.length) { const current = this.pending.shift()!; this.active.add(current.documentId); void this.handler(current).catch(() => undefined).finally(() => { this.active.delete(current.documentId); this.drain(); }); } }
}
