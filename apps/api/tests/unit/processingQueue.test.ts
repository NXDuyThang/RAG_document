import { InMemoryProcessingQueue } from "../../src/infrastructure/queue/InMemoryProcessingQueue";

test("bounds concurrency and keeps later jobs queued until capacity becomes available", async () => {
  const queue = new InMemoryProcessingQueue(2);
  const releases: Array<() => void> = [];
  const handled: string[] = [];
  queue.registerHandler(async (job) => { handled.push(job.documentId); await new Promise<void>((resolve) => releases.push(resolve)); });
  for (const documentId of ["a", "b", "c", "a"]) await queue.enqueue({ documentId });
  expect(handled).toEqual(["a", "b"]);
  expect(queue.depth()).toBe(3);
  releases[0]!();
  await new Promise((resolve) => setImmediate(resolve));
  expect(handled).toEqual(["a", "b", "c"]);
  releases.forEach((release) => release());
  await new Promise((resolve) => setImmediate(resolve));
  expect(queue.depth()).toBe(0);
});

test("a failed job releases capacity for the next document", async () => {
  const queue = new InMemoryProcessingQueue(1);
  const handled: string[] = [];
  await queue.enqueue({ documentId: "bad" });
  await queue.enqueue({ documentId: "good" });
  queue.registerHandler(async (job) => { handled.push(job.documentId); if (job.documentId === "bad") throw new Error("failed"); });
  await new Promise((resolve) => setImmediate(resolve));
  expect(handled).toEqual(["bad", "good"]);
  expect(queue.depth()).toBe(0);
});

test.each([0, -1, 1.5, NaN])("rejects invalid concurrency %s", (value) => { expect(() => new InMemoryProcessingQueue(value)).toThrow(); });

test("deduplicates active jobs and reports queue depth", async () => { const queue = new InMemoryProcessingQueue(); let release!: () => void; const blocked = new Promise<void>((resolve) => { release = resolve; }); const handled: string[] = []; queue.registerHandler(async (job) => { handled.push(job.documentId); await blocked; }); await Promise.all([queue.enqueue({ documentId: "doc" }), queue.enqueue({ documentId: "doc" })]); expect(queue.depth()).toBe(1); expect(handled).toEqual(["doc"]); release(); await new Promise((resolve) => setTimeout(resolve, 0)); expect(queue.depth()).toBe(0); });
