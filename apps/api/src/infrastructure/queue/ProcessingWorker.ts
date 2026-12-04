import type { ProcessingService } from "../../domain/processing/ProcessingService";
import type { ProcessingQueue } from "./ProcessingQueue";

/** Polls the durable Mongo backlog even when no browser or authenticated request exists. */
export async function startProcessingWorker(service: Pick<ProcessingService, "recoverOnStartup" | "pendingDocumentIds">, queue: ProcessingQueue, intervalMs: number, onError: () => void = () => undefined): Promise<() => void> {
  let running = false;
  let stopped = false;
  const sweep = async () => {
    if (running || stopped) return;
    running = true;
    try {
      await service.recoverOnStartup();
      for (const documentId of await service.pendingDocumentIds()) {
        if (stopped) break;
        await queue.enqueue({ documentId });
      }
    } finally { running = false; }
  };
  await sweep();
  const timer = setInterval(() => { void sweep().catch(onError); }, intervalMs);
  timer.unref();
  return () => { stopped = true; clearInterval(timer); };
}
