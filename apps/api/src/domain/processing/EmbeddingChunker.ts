import crypto from "crypto";
import { EmbeddingInputTooLongError, type EmbeddingProvider } from "../../infrastructure/ollama/EmbeddingProvider";
import type { ChunkDraft } from "./Chunker";
import { ProcessingError } from "./types";

/** Split only rejected TXT/MD inputs; never truncate, pool vectors, or alter canonical text. */
export async function embedTextChunks(drafts: ChunkDraft[], provider: EmbeddingProvider, cache: Map<string, readonly number[]>, dimensions: number, heartbeat: () => Promise<void>): Promise<ChunkDraft[]> {
  const missing = [...new Map(drafts.filter(chunk => !cache.has(chunk.content_hash)).map(chunk => [chunk.content_hash, chunk])).values()];
  if (!missing.length) return drafts;
  await heartbeat();
  try {
    const vectors = await provider.embedBatch(missing.map(chunk => chunk.content));
    if (vectors.length !== missing.length) throw new ProcessingError("EMBEDDING_COUNT_INVALID", "Embedding count does not match chunk count");
    if (vectors.some(vector => vector.length !== dimensions || vector.some(value => !Number.isFinite(value)))) throw new ProcessingError("EMBEDDING_INVALID", "Embedding vector is invalid");
    missing.forEach((chunk, index) => cache.set(chunk.content_hash, [...vectors[index]!]));
    return drafts;
  } catch (error) {
    if (error instanceof ProcessingError) throw error;
    if (!(error instanceof EmbeddingInputTooLongError)) throw new ProcessingError("EMBEDDING_PROVIDER_FAILED", "Không tạo được chỉ mục tìm kiếm. Hãy kiểm tra dịch vụ embedding và thử xử lý lại.");
  }
  if (missing.length > 1) {
    // Ollama does not report which input failed. Isolate inputs first;
    // valid chunks keep their content/hash rather than splitting the whole file.
    const result: ChunkDraft[] = [];
    for (const draft of drafts) result.push(...await embedTextChunks([draft], provider, cache, dimensions, heartbeat));
    return result;
  }
  const rejected = missing[0]!;
  const expanded = drafts.flatMap(draft => draft.content_hash === rejected.content_hash ? splitChunk(draft) : [draft]);
  return embedTextChunks(expanded, provider, cache, dimensions, heartbeat);
}

function splitChunk(draft: ChunkDraft): ChunkDraft[] {
  const points = Array.from(draft.content);
  if (points.length < 2) throw new ProcessingError("EMBEDDING_INPUT_TOO_LONG", "Model embedding không nhận được đoạn văn bản tối thiểu. Kiểm tra giới hạn model hoặc tiền tố embedding.");
  const middle = Math.floor(points.length / 2);
  let boundary = middle;
  for (let distance = 0; distance < Math.floor(points.length / 4); distance++) {
    if (/\s/u.test(points[middle - distance]!)) { boundary = middle - distance + 1; break; }
    if (/\s/u.test(points[middle + distance]!)) { boundary = middle + distance + 1; break; }
  }
  return [points.slice(0, boundary).join(""), points.slice(boundary).join("")].map(content => {
    const count = content.split(/\s+/u).filter(Boolean).length;
    return { ...draft, content, content_hash: crypto.createHash("sha256").update(content).digest("hex"), word_count: count, token_count: count };
  });
}
