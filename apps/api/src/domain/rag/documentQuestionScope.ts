import type { SearchDocument } from "../search/types";
import { isSimpleSelectedDocumentSummary, summaryName } from "./documentSummaryScope";
import { normalizeMetadata } from "./metadataQuestions";

export const DOCUMENT_SCOPE_NOTICE = "Trong tab này, mình chỉ trả lời trong phạm vi tài liệu đang mở. Để hỏi tài liệu khác, bạn hãy mở tài liệu đó hoặc chuyển sang Hỏi đáp chung.";

/** Compare only against the already authorized selection. An unmatched reference
 * never confirms whether another document exists or can be read. */
export function matchesSelectedDocumentReference(reference: string, document: SearchDocument): boolean {
  const plain = normalizeMetadata(reference).replace(/^(?:tai lieu|van ban)\s+/u, "").replace(/["“”'‘’]/gu, "").replace(/[?!.]+$/u, "").trim();
  const aliases = [document.title, document.document_code].filter((label): label is string => Boolean(label));
  const tokens: string[] = plain.match(/[\p{L}\p{N}]+/gu) ?? [];
  const titleTokens: string[] = normalizeMetadata(document.title).match(/[\p{L}\p{N}]+/gu) ?? [];
  return aliases.some((alias) => summaryName(alias) === summaryName(plain))
    || (tokens.length > 0 && tokens.every((token) => titleTokens.includes(token)));
}

/** Conservative explicit references only; questions about sections, requirements,
 * previous answers and ambiguous text remain the interpreter's responsibility. */
export function explicitlyRequestsAnotherDocument(question: string, document: SearchDocument): boolean {
  if (isSimpleSelectedDocumentSummary(question)) return false;
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "").trim();
  const markers = [...plain.matchAll(/\b(?:tai lieu|van ban)\s+/gu)];
  const candidates: string[] = [];
  for (let index = 0; index < markers.length; index += 1) {
    const marker = markers[index]!;
    const segment = plain.slice(marker.index! + marker[0].length, markers[index + 1]?.index ?? plain.length).trim();
    // A comma/conjunction after "this document" often introduces a content
    // question, not another source. A later explicit document marker is checked
    // independently; other ambiguous references stay with the semantic planner.
    if (/^(?:nay|do|tren|vua|dang mo|dang xem)(?:\s|[,;]|$)/u.test(segment)) continue;
    if (matchesSelectedDocumentReference(segment, document)) continue;
    const quoted = segment.match(/^["“'‘]([^"”'’]+)["”'’]/u)?.[1];
    candidates.push(quoted ?? segment.split(/\s+(?:va|voi)\s+|[,;]/u)[0]!);
  }
  for (const candidate of candidates) {
    const raw = candidate.replace(/\s+(?:va|voi)$/u, "").trim();
    if (!raw) continue;
    // Titles can contain words that also introduce a predicate: try the full
    // selected title/code before trimming question wording.
    if (matchesSelectedDocumentReference(raw, document)) continue;
    const quoted = raw.match(/^["“'‘]([^"”'’]+)["”'’]/u)?.[1];
    const reference = quoted ?? raw
      .replace(/\s+(?:co|khong|da|dang|noi|trinh bay|quy dinh|de cap|yeu cau|bao gom|do ai|duoc|thuoc|la gi|nhu the nao|cho toi|cho minh|giup toi|giup minh|ngan gon|chi tiet|nhe)\b.*$/u, "")
      .trim();
    if (!reference || /^(?:nay|do|tren|vua|dang mo|dang xem|nao|gi|thi|se|can|nen|phai|co|khong|da|chua|chia se|noi|gom|bao gom|thuoc|duoc|la|cua|ve|trong|loai|dang|pdf|docx?|xlsx?|chuong|dieu|muc|phan|trang|doan|buoc|cho biet|giai thich|phan tich|tom tat|liet ke)(?:\s|$)/u.test(reference)) continue;
    if (!matchesSelectedDocumentReference(reference, document)) return true;
  }
  return false;
}
