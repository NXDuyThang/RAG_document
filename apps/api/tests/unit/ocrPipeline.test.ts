import { OcrPipeline } from "../../src/domain/processing/OcrPipeline";

const image = (source: string) => ({ source, content: Buffer.from(source), mimeType: "image/png" });
const deferred = () => { let resolve!: (text: string) => void; const promise = new Promise<string>((done) => { resolve = done; }); return { promise, resolve }; };

test("prepares the next image while inference is busy and bounds prefetched buffers", async () => {
  const first = deferred();
  const second = deferred();
  const prepared: string[] = [];
  const consumed: string[] = [];
  const pipeline = new OcrPipeline({ recognize: async ({ source }) => source === "first" ? first.promise : source === "second" ? second.promise : "third" }, 2);
  const prepare = (source: string) => async () => { prepared.push(source); return image(source); };
  await pipeline.submit(prepare("first"), async (text) => { consumed.push(text); });
  await pipeline.submit(prepare("second"), async (text) => { consumed.push(text); });
  expect(prepared).toEqual(["first", "second"]);
  expect(consumed).toEqual([]);
  const third = pipeline.submit(prepare("third"), async (text) => { consumed.push(text); });
  await Promise.resolve();
  expect(prepared).toHaveLength(2);
  first.resolve("first-result");
  await third;
  expect(prepared).toEqual(["first", "second", "third"]);
  second.resolve("second-result");
  await pipeline.drain();
  expect(consumed).toEqual(expect.arrayContaining(["first-result", "second-result", "third"]));
});

test("finishes CPU preparation before releasing the source PDF page", async () => {
  const rendering = deferred();
  const inferred = deferred();
  const pipeline = new OcrPipeline({ recognize: async () => inferred.promise });
  let returned = false;
  const submit = pipeline.submit(async () => { await rendering.promise; return image("page"); }, async () => undefined).then(() => { returned = true; });
  await Promise.resolve();
  expect(returned).toBe(false);
  rendering.resolve("rendered");
  await submit;
  expect(returned).toBe(true);
  inferred.resolve("recognized");
  await pipeline.drain();
});

test("propagates preparation and inference failures instead of producing partial READY text", async () => {
  const prepareFailure = new OcrPipeline({ recognize: async () => "unused" });
  await expect(prepareFailure.submit(async () => { throw new Error("render failed"); }, async () => undefined)).rejects.toThrow("render failed");
  await expect(prepareFailure.drain()).rejects.toThrow("render failed");
  const inferenceFailure = new OcrPipeline({ recognize: async () => { throw new Error("inference failed"); } });
  await inferenceFailure.submit(async () => image("page"), async () => undefined);
  await expect(inferenceFailure.drain()).rejects.toThrow("inference failed");
});

test.each([0, -1, 1.5])("rejects invalid prefetch capacity %s", (capacity) => {
  expect(() => new OcrPipeline({ recognize: async () => "" }, capacity)).toThrow();
});
