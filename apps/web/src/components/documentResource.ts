export class DocumentResponseError extends Error {
  constructor(readonly status: number) { super("Document resource unavailable"); }
}

/** Bound headers and body reads; abort navigation and stalled presentation requests. */
export async function readDocumentResource<T>(url: string, init: RequestInit, consume: (response: Response) => Promise<T>, timeoutMs = 30_000): Promise<T> {
  const controller = new AbortController();
  const signal = init.signal;
  if (signal?.aborted) throw new DOMException("Document request cancelled", "AbortError");
  let rejectCancellation!: (reason: Error) => void;
  const cancellation = new Promise<never>((_resolve, reject) => { rejectCancellation = reject; });
  const cancel = () => { controller.abort(); rejectCancellation(new DOMException("Document request cancelled", "AbortError")); };
  const timer = setTimeout(() => { controller.abort(); rejectCancellation(new Error("Document request timed out")); }, timeoutMs);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const work = (async () => {
      const response = await fetch(url, { ...init, cache: "no-store", signal: controller.signal });
      if (!response.ok) { await response.body?.cancel(); throw new DocumentResponseError(response.status); }
      return consume(response);
    })();
    return await Promise.race([work, cancellation]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
