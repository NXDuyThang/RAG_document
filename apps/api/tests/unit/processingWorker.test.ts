import { startProcessingWorker } from "../../src/infrastructure/queue/ProcessingWorker";
import { InMemoryProcessingQueue } from "../../src/infrastructure/queue/InMemoryProcessingQueue";
import type { ProcessingService } from "../../src/domain/processing/ProcessingService";

test("discovers persisted jobs at startup and later without browser activity, deduplicating active work", async () => {
  jest.useFakeTimers();
  const pending = ["saved-before-restart"];
  const handled: string[] = [];
  const releases: Array<() => void> = [];
  const queue = new InMemoryProcessingQueue();
  queue.registerHandler(async (job) => { handled.push(job.documentId); await new Promise<void>((resolve) => releases.push(resolve)); });
  const recovery = jest.fn(async () => undefined);
  const service = { recoverOnStartup: recovery, pendingDocumentIds: async () => pending } as unknown as ProcessingService;
  const stop = await startProcessingWorker(service, queue, 100);
  try {
    expect(handled).toEqual(["saved-before-restart"]);
    await jest.advanceTimersByTimeAsync(200);
    expect(handled).toHaveLength(1);
    pending.splice(0, 1, "uploaded-without-client-polling");
    releases[0]!();
    await jest.advanceTimersByTimeAsync(100);
    expect(handled).toEqual(["saved-before-restart", "uploaded-without-client-polling"]);
    expect(recovery.mock.calls.length).toBeGreaterThan(1);
    stop();
    const count = recovery.mock.calls.length;
    await jest.advanceTimersByTimeAsync(200);
    expect(recovery).toHaveBeenCalledTimes(count);
  } finally { stop(); releases.forEach((release) => release()); jest.useRealTimers(); }
});

test("a temporary database failure does not stop subsequent sweeps", async () => {
  jest.useFakeTimers();
  const recover = jest.fn(async () => undefined).mockRejectedValueOnce(new Error("temporary"));
  const errors = jest.fn();
  const service = { recoverOnStartup: jest.fn(async () => undefined), pendingDocumentIds: jest.fn(async () => [] as string[]) };
  const queue = new InMemoryProcessingQueue();
  const stop = await startProcessingWorker(service as unknown as ProcessingService, queue, 100, errors);
  service.recoverOnStartup = recover;
  try {
    await jest.advanceTimersByTimeAsync(200);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(recover).toHaveBeenCalledTimes(2);
  } finally { stop(); jest.useRealTimers(); }
});
