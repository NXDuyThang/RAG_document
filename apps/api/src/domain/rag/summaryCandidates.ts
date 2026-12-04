import type { SearchCandidate, SearchDocument, SearchRepository } from "../search/types";
import { selectSummaryCandidates } from "./documentSummaryScope";

/** Bounded source sampling; never imply that a sampled summary covers every paragraph. */
export async function readSummaryCandidates(repository: SearchRepository, document: SearchDocument, limit: number, candidateBudget: number): Promise<SearchCandidate[]> {
  if (!repository.readDocumentChunks) return [];
  const budget = Math.max(limit, candidateBudget);
  const valid = (rows: SearchCandidate[]) => rows.filter((row) => row.match_type === "CHUNK" && row.document_id === document.id);
  const count = document.chunk_count;
  if (!Number.isSafeInteger(count) || count! <= budget) return selectSummaryCandidates(valid(await repository.readDocumentChunks(document.id, 0, budget)), limit);
  const windows = Math.min(limit === 2 ? 2 : 3, budget);
  const sizes = Array.from({ length: windows }, (_, index) => Math.floor(budget / windows) + (index < budget % windows ? 1 : 0));
  const groups = await Promise.all(sizes.map(async (size, index) => {
    const offset = Math.floor((count! - size) * index / Math.max(1, windows - 1));
    return valid(await repository.readDocumentChunks!(document.id, offset, size))
      .filter((row) => row.content.trim()).sort((a, b) => b.content.trim().length - a.content.trim().length || (a.chunk_index ?? 0) - (b.chunk_index ?? 0));
  }));
  if (limit === 1) return selectSummaryCandidates(groups.flat(), limit);
  const selected: SearchCandidate[] = []; const seen = new Set<string>();
  while (selected.length < limit && groups.some((group) => group.length)) {
    for (const group of groups) {
      let candidate: SearchCandidate | undefined;
      while ((candidate = group.shift())) {
        const content = candidate.content.normalize("NFC").replace(/\s+/gu, " ").trim().toLocaleLowerCase("vi");
        if (seen.has(content)) continue;
        seen.add(content); selected.push(candidate); break;
      }
      if (selected.length === limit) break;
    }
  }
  return selected.sort((a, b) => (a.chunk_index ?? 0) - (b.chunk_index ?? 0));
}
