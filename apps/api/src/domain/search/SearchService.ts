import { DependencyUnavailableError } from "../../common/errors/httpErrors";
import { normalizeReadableText } from "../../common/text/normalizeReadableText";
import type { EmbeddingProvider } from "../../infrastructure/ollama/EmbeddingProvider";
import type { UserRecord } from "../auth/types";
import type { SearchCandidate, SearchDocument, SearchInput, SearchRepository, SearchResult } from "./types";
import { countLiteralOccurrences, identifierTerms, isExactKeywordQuery, literalQueryTerms } from "./queryTerms";

interface RankedCandidate extends SearchCandidate { score: number; bestSignal: number }

export class SearchService {
  constructor(
    private readonly repository: SearchRepository,
    private readonly embeddings: EmbeddingProvider,
    private readonly config: { keywordCandidates: number; vectorCandidates: number; rrfK: number; dimensions: number; embeddingModel: string },
    private readonly log: (event: Record<string, unknown>) => void = () => undefined,
  ) {}

  async search(input: SearchInput, user: UserRecord): Promise<{ results: SearchResult[]; total: number; totalDocuments: number; totalOccurrences: number }> {
    const startedAt = Date.now();
    const documents = await this.repository.findAuthorizedDocuments(user, input);
    const documentIds = documents.map((document) => document.id);
    if (documentIds.length === 0) {
      this.logSearch(input.mode, startedAt, 0, 0, 0);
      return { results: [], total: 0, totalDocuments: 0, totalOccurrences: 0 };
    }

    const exact = isExactKeywordQuery(input.query);
    const keyword = input.mode === "SEMANTIC" && !exact
      ? []
      : await this.repository.keywordCandidates(input.query, documentIds, this.config.keywordCandidates);
    const vector = input.mode === "KEYWORD" || exact
      ? []
      : await this.semanticCandidates(input.query, documentIds);
    const ranked = input.mode === "HYBRID" && !exact
      ? this.fuse(keyword, vector)
      : this.rankSingle(exact || input.mode === "KEYWORD" ? keyword : vector);
    const rankedWithCodes = input.mode !== "SEMANTIC" || exact
      ? this.prioritizeDocumentCodes(ranked, documents, input.query, exact)
      : ranked;

    const documentById = new Map(documents.map((document) => [document.id, document]));
    const matches: SearchResult[] = [];
    for (const candidate of rankedWithCodes) {
      const document = documentById.get(candidate.document_id);
      if (!document) continue;
      matches.push({
        match_type: candidate.match_type,
        chunk_id: candidate.match_type === "CHUNK" ? candidate.key : null,
        chunk_index: candidate.match_type === "CHUNK" ? candidate.chunk_index ?? null : null,
        document_id: document.id,
        document_code: document.document_code ?? null,
        title: document.title,
        version: document.version ?? null,
        page_number: candidate.page_number ?? null,
        source_location: candidate.source_location ?? null,
        heading_path: candidate.heading_path ?? [],
        section_number: candidate.section_number ?? null,
        section_title: candidate.section_title ?? null,
        element_ids: candidate.element_ids ?? [],
        table_id: candidate.table_id ?? null,
        source_row_ids: candidate.source_row_ids ?? [],
        content_type: candidate.content_type ?? null,
        source_type: candidate.source_type ?? null,
        sheet_name: candidate.sheet_name ?? null,
        range: candidate.range ?? null,
        row_from: candidate.row_from ?? null,
        row_to: candidate.row_to ?? null,
        column_from: candidate.column_from ?? null,
        column_to: candidate.column_to ?? null,
        token_count: candidate.token_count ?? null,
        word_count: candidate.word_count ?? candidate.token_count ?? null,
        document_version: candidate.document_version ?? document.version ?? null,
        content_revision: candidate.content_revision ?? null,
        occurrence_count: candidate.match_type === "CHUNK" ? candidate.occurrence_count ?? countLiteralOccurrences(candidate.content, input.query) : 0,
        excerpt: createExcerpt(candidate.content, input.query),
        score: candidate.score,
      });
    }

    const offset = (input.page - 1) * input.limit;
    const results = matches.slice(offset, offset + input.limit);
    const totalOccurrences = identifierTerms(input.query).length
      ? await this.repository.countIdentifierOccurrences(input.query, documentIds)
      : matches.reduce((total, match) => total + match.occurrence_count, 0);
    this.logSearch(input.mode, startedAt, documentIds.length, keyword.length + vector.length, results.length);
    return { results, total: matches.length, totalDocuments: new Set(matches.map((match) => match.document_id)).size, totalOccurrences };
  }

  private prioritizeDocumentCodes(ranked: RankedCandidate[], documents: readonly SearchDocument[], query: string, exact: boolean): RankedCandidate[] {
    const term = (exact ? literalQueryTerms(query)[0] ?? "" : query.trim()).normalize("NFC").toLocaleLowerCase("vi");
    if (!term) return ranked;

    const metadata = new Map(ranked.filter((candidate) => candidate.match_type === "METADATA").map((candidate) => [candidate.document_id, candidate]));
    const fullMatches: RankedCandidate[] = [];
    const partialMatches: RankedCandidate[] = [];
    const matchedIds = new Set<string>();
    for (const document of documents) {
      const code = document.document_code?.normalize("NFC").toLocaleLowerCase("vi");
      if (!code?.includes(term)) continue;
      const candidate: RankedCandidate = metadata.get(document.id) ?? {
        key: `metadata:${document.id}`, match_type: "METADATA", document_id: document.id,
        content: document.description || document.title, raw_score: 0, score: 0, bestSignal: 0,
      };
      (code === term ? fullMatches : partialMatches).push(candidate);
      matchedIds.add(document.id);
    }
    if (!matchedIds.size) return ranked;
    const otherMatches = ranked.filter((candidate) => candidate.match_type !== "METADATA" || !matchedIds.has(candidate.document_id));
    return [...fullMatches, ...partialMatches, ...otherMatches];
  }

  private async semanticCandidates(query: string, documentIds: string[]): Promise<SearchCandidate[]> {
    try {
      const vectors = await this.embeddings.embedBatch([query]);
      if (vectors.length !== 1 || vectors[0]?.length !== this.config.dimensions || vectors[0].some((value) => !Number.isFinite(value))) {
        throw new Error("Invalid query embedding");
      }
      return await this.repository.vectorCandidates(vectors[0], documentIds, this.config.vectorCandidates, this.config.embeddingModel);
    } catch {
      throw new DependencyUnavailableError("Không thể tạo embedding cho truy vấn tìm kiếm");
    }
  }

  private rankSingle(candidates: SearchCandidate[]): RankedCandidate[] {
    return candidates
      .map((candidate) => ({ ...candidate, score: candidate.raw_score, bestSignal: candidate.raw_score }))
      .sort(compareRanked);
  }

  private fuse(keyword: SearchCandidate[], vector: SearchCandidate[]): RankedCandidate[] {
    const fused = new Map<string, RankedCandidate>();
    const add = (candidate: SearchCandidate, rank: number) => {
      const contribution = 1 / (this.config.rrfK + rank);
      const current = fused.get(candidate.key);
      if (current) {
        current.score += contribution;
        current.bestSignal = Math.max(current.bestSignal, candidate.raw_score);
        current.occurrence_count = Math.max(current.occurrence_count ?? 0, candidate.occurrence_count ?? 0);
      } else {
        fused.set(candidate.key, { ...candidate, score: contribution, bestSignal: candidate.raw_score });
      }
    };
    keyword.forEach((candidate, index) => add(candidate, index + 1));
    vector.forEach((candidate, index) => add(candidate, index + 1));
    return [...fused.values()].sort(compareRanked);
  }

  private logSearch(mode: SearchInput["mode"], startedAt: number, authorizedCount: number, candidateCount: number, resultCount: number) {
    this.log({ event: "search_completed", mode, latency_ms: Date.now() - startedAt, authorized_document_count: authorizedCount, candidate_count: candidateCount, result_count: resultCount });
  }
}


function compareRanked(left: RankedCandidate, right: RankedCandidate): number {
  return right.score - left.score || right.bestSignal - left.bestSignal || left.key.localeCompare(right.key);
}

export function createExcerpt(content: string, query: string, maxLength = 320): string {
  const clean = normalizeReadableText([...content.normalize("NFC")].filter((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  }).join("")).replace(/\s+/gu, " ").trim();
  if (clean.length <= maxLength) return clean;
  const terms = literalQueryTerms(query).map((term) => term.toLocaleLowerCase("vi"));
  const lowered = clean.toLocaleLowerCase("vi");
  const leadingListMarker = /^(?:\d+|[IVX]+)[.)]\s*/u.exec(clean)?.[0].length ?? 0;
  const matchAt = terms.map((term) => lowered.indexOf(term)).filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? leadingListMarker;
  const { start, end } = excerptBoundaries(clean, matchAt, maxLength);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end).trim()}${end < clean.length ? "…" : ""}`;
}

function excerptBoundaries(content: string, matchAt: number, maxLength: number): { start: number; end: number } {
  const prefix = content.slice(0, matchAt);
  const boundaryPattern = /[.!?;:](?:["”’)]?)(?=\s|$|["“‘]|[a-zđ]\)|\d+[.)])/giu;
  const previousBoundaries = [...prefix.matchAll(boundaryPattern)];
  const previous = previousBoundaries.at(-1);
  let sentenceStart = previous?.index === undefined ? 0 : previous.index + previous[0].length;
  while (sentenceStart < matchAt && isWhitespace(content[sentenceStart]!)) sentenceStart += 1;
  const suffix = content.slice(matchAt);
  const next = boundaryPattern.exec(suffix);
  const sentenceEnd = next?.index === undefined ? content.length : matchAt + next.index + next[0].length;

  if (sentenceEnd - sentenceStart <= maxLength) return { start: sentenceStart, end: sentenceEnd };

  let start = Math.max(0, Math.min(matchAt - Math.floor(maxLength / 3), content.length - maxLength));
  let end = Math.min(content.length, start + maxLength);
  if (start > 0 && !isWhitespace(content[start - 1]!) && !isWhitespace(content[start]!)) {
    while (start < matchAt && !isWhitespace(content[start]!)) start += 1;
    while (start < matchAt && isWhitespace(content[start]!)) start += 1;
  }
  if (end < content.length && !isWhitespace(content[end - 1]!) && !isWhitespace(content[end]!)) {
    while (end > matchAt && !isWhitespace(content[end - 1]!)) end -= 1;
  }
  return { start, end };
}

function isWhitespace(character: string): boolean {
  return /\s/u.test(character);
}
