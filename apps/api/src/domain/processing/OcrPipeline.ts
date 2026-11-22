import type { OcrImageInput, OcrProvider } from "../../infrastructure/ollama/OcrProvider";

/** Bounded CPU preparation overlaps inference; never keeps a whole PDF's images in memory. */
export class OcrPipeline {
  private readonly pending = new Set<Promise<void>>();
  private failure?: { cause: unknown };

  constructor(private readonly provider: OcrProvider, private readonly capacity = 2) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error("Invalid OCR prefetch capacity");
  }

  async submit(prepare: () => Promise<OcrImageInput>, consume: (text: string) => Promise<void>): Promise<void> {
    while (this.pending.size >= this.capacity) await Promise.race(this.pending);
    if (this.failure) throw this.failure.cause;
    const prepared = Promise.resolve().then(prepare);
    const work = (async () => { const image = await prepared; const text = await this.provider.recognize(image); await consume(text); })()
      .catch((error: unknown) => { this.failure ??= { cause: error }; })
      .finally(() => this.pending.delete(work));
    this.pending.add(work);
    // pdf-parse destroys its document after pagerender returns. Finish CPU rendering
    // before releasing that page; GPU inference only needs the resulting image buffer.
    await prepared.catch((error: unknown) => { this.failure ??= { cause: error }; throw error; });
  }

  async drain(): Promise<void> {
    await Promise.all(this.pending);
    if (this.failure) throw this.failure.cause;
  }
}
