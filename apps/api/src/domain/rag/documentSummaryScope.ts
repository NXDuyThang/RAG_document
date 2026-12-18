import type { SearchCandidate, SearchDocument } from "../search/types";
import { normalizeMetadata } from "./metadataQuestions";

export function requestsDocumentSummary(question: string): boolean {
  const request = question.normalize("NFC").replace(/^\s*(?:xin chào|xin chao|chào|chao|hello|hi)(?:\s+(?:bạn|ban))?[!.,:;?\s]+/iu, "").replace(/^\s*bạn\s+(?:có thể\s+)?/iu, "");
  const plain = normalizeMetadata(request);
  return /^(?:(?:hay|vui long|lam on|giup toi|giup minh|cho toi|cho minh|toi muon|minh muon|co the|toi can|minh can|nho ban|ban co the)\s+)*(?:(?:lap|tao|ke)\s+bang\s+)?(?:tom tat|tong hop)\b/u.test(plain);
}

export function requestsSummaryTable(question: string): boolean {
  const original = question.normalize("NFC").toLowerCase();
  return /\b(?:bảng|table)\b/u.test(original) || /\b(?:lap bang|tao bang|ke bang|dang bang|bang tom tat)\b/u.test(normalizeMetadata(question));
}

/** Only self-contained overview requests; names, history references and extra
 * operations intentionally fail the anchored grammar and keep the planner. */
export function isSimpleSelectedDocumentSummary(question: string): boolean {
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "").trim()
    .replace(/^(?:(?:hay|vui long|lam on|toi muon|minh muon|ban co the|ban|giup toi|giup minh)\s+)*/u, "")
    .replace(/(?:\s+(?:(?:cho|giup) (?:toi|minh)|nhe|voi))+$/u, "")
    .replace(/^tom luoc\b/u, "tom tat")
    .replace(/\s+(?:thanh|bang|duoi dang) (?:mot )?doan van$/u, "");
  const source = "(?:tai lieu|van ban)(?: (?:nay|dang mo|dang xem|vua tai len))?";
  const detail = "(?:ngan gon|noi dung(?: chinh)?|(?:cac )?(?:diem|y) chinh)";
  return new RegExp(`^tom tat(?: lai)?(?: ${detail})?(?: (?:cua )?${source})?(?: ${detail})?$`, "u").test(plain)
    || new RegExp(`^(?:cac )?(?:diem|y) chinh cua ${source}(?: la gi)?$`, "u").test(plain)
    || new RegExp(`^noi dung chinh(?: cua ${source})?(?: la gi)?$`, "u").test(plain)
    || new RegExp(`^${source} noi ve noi dung gi$`, "u").test(plain);
}

export function summaryName(value: string): string {
  return normalizeMetadata(value).replace(/\.(?:pdf|docx?|xlsx?)$/u, "").replace(/[^\p{L}\p{N}]/gu, "");
}

/** Presentation follows the resolved source count, not a guessed format from the model/history. */
export function summaryFormat(sourceCount: number): "prose" | "table" {
  return sourceCount > 1 ? "table" : "prose";
}

export function cleanSummarySourceLabels(answer: string, sources: Array<{ key: string; title: string; code?: string; content: string }>): string {
  const internal = sources.filter((source) => /^C\d+$/u.test(source.key) && !sources.some((item) => new RegExp(`(?<![\\p{L}\\p{N}_])${source.key}(?![\\p{L}\\p{N}_])`, "u").test([item.title, item.code, item.content].filter(Boolean).join("\n"))));
  if (!internal.length) return answer;
  const keys = internal.map((source) => source.key).sort((a, b) => b.length - a.length).join("|");
  const marker = `(?:${keys})`;
  // Remove citation annotations, but keep actual document codes/terms such as a source-authored C1.
  let result = answer.replace(new RegExp(`[\\[(【]\\s*${marker}(?:\\s*[,;/]\\s*${marker})*\\s*[\\])】]`, "gu"), "");
  result = result.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${marker}(?![\\p{L}\\p{N}_])`, "gu"), (key) => internal.find((source) => source.key === key)!.title);
  return result.replace(/[ \t]+(?=[,.;:!?])/gu, "").replace(/[ \t]{2,}/gu, " ").trim();
}

export function isProseSummary(answer: string): boolean {
  return !/(?:^|\n)\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\|)/u.test(answer)
    && !/(?:^|\n)\s*\|?\s*:?-{3,}.*\|/u.test(answer);
}

/** Prefer substantive text over short cover/heading chunks in a bounded opening window. */
export function selectSummaryCandidates(candidates: SearchCandidate[], limit: number): SearchCandidate[] {
  const seen = new Set<string>();
  return candidates.map((candidate, index) => ({ candidate, index, text: candidate.content.normalize("NFC").replace(/\s+/gu, " ").trim() }))
    .filter(({ text }) => { const key = text.toLocaleLowerCase("vi"); if (!key || seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => b.text.length - a.text.length || a.index - b.index).slice(0, limit)
    .sort((a, b) => a.index - b.index).map(({ candidate }) => candidate);
}

/** Resolve named summaries only against the already authorized catalog. */
export function documentSummaryScope(question: string, documents: SearchDocument[]): { documents?: SearchDocument[]; clarification?: string; sourceCount?: number } {
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "");
  if (!requestsDocumentSummary(question)) return {};
  if (/\b(do ai|ai (?:dang|tai)|thuoc (?:loai|phong)|phien ban|dinh dang)\b/u.test(plain)) return {};
  const tail = plain.match(/\b(?:tai lieu|van ban)\s+(.+)$/u)?.[1];
  if (!tail || /^(nay|do|tren|vua|nao|gi|trong|thuoc|cua|ve)\b/u.test(tail)) return {};
  const label = tail.replace(/\s+(?:ngan gon|chi tiet|duoi dang bang)$/u, "").replace(/["'“”‘’]/gu, "").trim();
  if (!label) return { clarification: "Bạn vui lòng nêu tên hoặc mã tài liệu cần tóm tắt." };
  const matches = (name: string) => {
    const exact = documents.filter((doc) => normalizeMetadata(doc.title) === name || normalizeMetadata(doc.document_code ?? "") === name);
    return exact.length ? exact : documents.filter((doc) => summaryName(doc.title) === summaryName(name) || (doc.document_code && summaryName(doc.document_code) === summaryName(name)));
  };
  const whole = matches(label);
  const labels = whole.length ? [label] : label.split(/\s+(?:va|voi)\s+|\s*,\s*/u);
  const count = plain.match(/\b(\d+|hai|ba) (?:tai lieu|van ban)\b/u)?.[1];
  const requestedCount = count === "hai" ? 2 : count === "ba" ? 3 : count ? Number(count) : labels.length;
  const sourceCount = Number.isSafeInteger(requestedCount) && requestedCount > 0 ? requestedCount : labels.length;
  const selected: SearchDocument[] = [];
  for (const name of labels) {
    const exact = matches(name);
    const withoutMarker = name.replace(/^(?:tai lieu|van ban)\s+/u, "");
    const marked = exact.length ? exact : matches(withoutMarker);
    const found = marked.length ? marked : matches(withoutMarker.replace(/\s+(?:(?:cho|giup) (?:toi|minh)(?: (?:nhe|voi))?|nhe|voi)$/u, ""));
    if (found.length !== 1) return { clarification: "Bạn vui lòng nêu tên hoặc mã chính xác của từng tài liệu cần tóm tắt.", sourceCount };
    selected.push(found[0]!);
  }
  const unique = [...new Map(selected.map((doc) => [doc.id, doc])).values()];
  const expected = count === "hai" ? 2 : count === "ba" ? 3 : count ? Number(count) : unique.length;
  if (expected !== unique.length) return { clarification: "Bạn vui lòng nêu đủ tên hoặc mã của các tài liệu cần tóm tắt.", sourceCount };
  return { documents: unique };
}
