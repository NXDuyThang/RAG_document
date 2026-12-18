import { documentSummaryScope, requestsDocumentSummary, requestsSummaryTable, summaryName } from "./documentSummaryScope";
import { normalizeMetadata } from "./metadataQuestions";
import type { UserRecord } from "../auth/types";
import type { SearchRepository } from "../search/types";
import type { ChatRecordInput, ConversationContext, RagInput } from "./types";

export const SUMMARY_SOURCE_REQUEST = "Bạn muốn tóm tắt tài liệu nào? Bạn có thể gửi tên hoặc mã tài liệu.";
export const SUMMARY_SOURCE_UNAVAILABLE = "Mình chưa tìm thấy đủ tài liệu khớp với thông tin bạn gửi trong kho bạn có quyền đọc. Bạn có thể hỏi ngay trong tab Hỏi đáp sau khi mở tài liệu từ kho.";

/** Candidate slot values, not a new self-contained question or instruction. */
export function sourceReplyLabels(question: string): string[] | undefined {
  const plain = normalizeMetadata(question.replace(/[\r\n]+/gu, ","));
  if (/[?!]/u.test(plain) || /^(?:tom tat|tong hop|lap bang|hay|vui long|giai thich|phan tich|so sanh|liet ke|danh sach|co |tai sao|vi sao|the nao|toi muon|toi can|y (?:cua toi|toi|minh) la)\b/u.test(plain)
    || /\b(?:bao nhieu|la gi|nghia la gi|the nao)\b/u.test(plain)) return undefined;
  const text = plain.replace(/^(?:cac ma tai lieu|ma tai lieu|cac ma|ma)\b\s*:?\s*/u, "");
  const labels = text.split(/\s*[,;]\s*|\s+(?:va|voi)\s+/u).map((part) => part.replace(/^["“'‘]|["”'’]$/gu, "").trim());
  return labels.every((part) => part && /^[\p{L}\p{N}\s._/-]+$/u.test(part) && /\p{L}/u.test(part)) ? labels : undefined;
}

export async function resolveSourceReply(input: RagInput, labels: string[], previous: (ChatRecordInput & { expires_at?: Date }) | null, user: UserRecord, repository: SearchRepository): Promise<{ question: string; context?: ConversationContext; clarification?: string } | undefined> {
  const valid = previous && previous.user_id === user.id && previous.session_id === input.session_id && (!previous.expires_at || previous.expires_at.getTime() > Date.now()) && previous.status === "NO_CONTEXT";
  const stored = valid ? previous.conversation_context?.pending_action : undefined;
  // Recover old records written before pending_action existed, without reading the old answer.
  const pending = stored?.kind === "document_summary" ? stored : valid && requestsDocumentSummary(previous.question)
    ? { kind: "document_summary" as const, format: requestsSummaryTable(previous.question) ? "table" as const : "prose" as const, source_count: documentSummaryScope(previous.question, []).sourceCount } : undefined;
  if (pending) {
    const count = Number.isSafeInteger(pending.source_count) && pending.source_count! > 0 ? `${pending.source_count} ` : "";
    const question = `${pending.format === "table" ? "Lập bảng tóm tắt" : "Tóm tắt"} ${count}tài liệu ${labels.join(", ")}`;
    const filters = { ...previous!.conversation_context?.filters, ...input.filters };
    const scope = documentSummaryScope(question, await repository.findAuthorizedDocuments(user, filters));
    if (!scope.documents?.length) return {
      question: input.question,
      clarification: SUMMARY_SOURCE_UNAVAILABLE,
      context: { query: previous!.conversation_context?.query ?? previous!.question, filters, pending_action: pending },
    };
    return { question, context: { query: previous!.conversation_context?.query ?? previous!.question, filters, document_ids: scope.documents.map(doc => doc.id) } };
  }
  const compactCodes = labels.every((label) => !/\s/u.test(label));
  if (!compactCodes) return undefined;
  const documents = await repository.findAuthorizedDocuments(user, input.filters ?? {});
  const hasKnownCode = labels.some((label) => documents.some((doc) => doc.document_code && summaryName(doc.document_code) === summaryName(label)));
  const looksLikeCodes = input.question.trim() === input.question.trim().toLocaleUpperCase("vi") || labels.some((label) => /\d/u.test(label));
  if (hasKnownCode || looksLikeCodes) return { question: input.question, clarification: "Nếu đây là mã tài liệu, bạn muốn tóm tắt, so sánh hay tra cứu nội dung nào? Mình sẽ đối chiếu mã trong kho tài liệu, không tự đoán ý nghĩa của mã." };
  return undefined;
}
