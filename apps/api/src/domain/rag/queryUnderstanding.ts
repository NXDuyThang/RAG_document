import { asksDocumentContent, documentSubjects, isDocumentReference, normalizeMetadata, parseDocumentCategoryCount, parseMetadataQuestion, parseSystemCatalogQuestion } from "./metadataQuestions";
import { requestsDocumentSummary, requestsSummaryTable } from "./documentSummaryScope";
import { socialReply } from "./socialReplies";
import type { RagFilters } from "./types";

export type QueryIntent = "social" | "management" | "accounts" | "shared_documents" | "category_documents" | "system_catalog" | "metadata" | "summary" | "document_catalog" | "document_content" | "general";

export function refersToPreviousAnswer(question: string): boolean {
  const plain = normalizeMetadata(question);
  // An answer's second point is not the second document in a catalogue.
  return /\b(?:y|diem|buoc|hang|cot) (?=(?:thu|so) |\d+\b)(?:thu |so )?(?:\d+|nhat|hai|ba|tu|nam|sau|bay|tam|chin|muoi)\b/u.test(plain)
    || /\b(?:giai thich|phan tich|noi|lam) (?:ro|ky|cu the)(?: hon)?\b/u.test(plain);
}

export function requiresDocumentAgent(question: string): boolean {
  const plain = normalizeMetadata(question);
  return /\b(so sanh|doi chieu|khac (?:nhau|biet)|giong nhau|compare|comparison|differences?|quan he|tham chieu|vien dan|lien ket|duoc thay the|thay the (?:cho )?(?:tai lieu|van ban))\b/u.test(plain)
    || /\b(tong hop|tom tat|phan tich|synthesize|summarize|analyse|analyze)\b.*\b((?:cac|nhieu|hai|ba|nhung|toan bo) (?:tai lieu|van ban)|documents|across)\b/u.test(plain)
    || /\b(tai lieu|van ban)\b.*\b(thay the|lien quan (?:den|toi|voi))\b/u.test(plain);
}

export function explicitDocumentQuestion(question: string): boolean {
  const plain = normalizeMetadata(question);
  return /\b(tai lieu|van ban|ho so|noi bo|kho tri thuc|phong ban|thoi han|quy che|quy dinh|(?:so sanh|doi chieu) noi dung|documents?|internal)\b/u.test(plain)
    || /\b(tai khoan|nguoi dung)\b.*\b(bi khoa|mat khau|cong ty|nghi viec)\b|\b(quy trinh|chinh sach|thu hoi|cap)\b.*\btai khoan\b/u.test(plain)
    || /\b(quy trinh|noi quy|bieu mau|nghi phep|cong tac phi|cham cong|lam viec tu xa|hoan ung|bang luong|tien thuong|hop dong lao dong|bao hiem xa hoi)\b/u.test(plain)
    || /\b(?:chinh sach|thu tuc|huong dan|chi phi)\b.*\b(?:cong ty|co quan|doanh nghiep|nhan vien)\b/u.test(plain);
}

export function parseCatalogQuestion(question: string): { kind: "count" | "list"; subject: string } | null {
  if (asksDocumentContent(question)) return null;
  const plain = normalizeMetadata(question);
  if (!/\b(tai lieu|van ban|ho so)\b/u.test(plain)) return null;
  const kind = /\b(?:(?:bao nhieu|may) (?:tai lieu|van ban|ho so)|so luong|so tai lieu|so van ban|so ho so|dem|tong so)\b/u.test(plain) ? "count"
    : /\b(?:(?:danh sach|liet ke|ke ra) (?:cac |nhung )?(?:tai lieu|van ban|ho so)|nhung tai lieu|cac tai lieu)\b/u.test(plain) ? "list" : null;
  if (!kind) return null;
  const match = question.match(/(?:^|\s)(?:về|ve|liên quan (?:đến|tới)|lien quan (?:den|toi)|có tên|co ten)\s+(.+?)(?:[?.!]\s*)?$/iu);
  return { kind, subject: match?.[1]?.trim().replace(/[?.!]+$/u, "") ?? "" };
}

/** One shared interpretation for execution and evaluation. No model, I/O or test data here. */
export function understandQuery(question: string, filters?: RagFilters, anchored = false) {
  const plain = normalizeMetadata(question);
  const subjects = documentSubjects(question);
  const reference = isDocumentReference(question);
  const scoped = Object.keys(filters ?? {}).length > 0 || anchored;
  const management = /^(?:(?:hay|vui long|giup toi|toi muon|lam on)\s+)?(?:xoa|khoa (?:tai khoan|tai lieu)|cap quyen|doi quyen|tao tai khoan)\b/u.test(plain) && !asksDocumentContent(question);
  const accountCount = /\b(?:bao nhieu|may|tong so|so luong|dem)(?: cac)? (?:tai khoan|nguoi dung|users?)\b/u.test(plain);
  const accountList = /\b(?:danh sach|liet ke|ke ra|hien thi|xem)(?: danh sach)?(?: tat ca| toan bo)?(?: cac|nhung)? (?:tai khoan|nguoi dung|users?)\b/u.test(plain);
  const accounts = (accountCount || accountList)
    && !filters?.document_ids?.length && !reference && !/\b(tai lieu|van ban|ho so|theo|quy dinh|quy che|chinh sach)\b/u.test(plain);
  const account = accounts ? {
    kind: accountCount ? "count" as const : "list" as const,
    supported: accountCount
      ? /^(?:(?:hien tai|hien nay|trong he thong|he thong|he thong nay|toi muon biet|cho toi biet|co|tong cong)\s+)*(?:co )?(?:bao nhieu|may|tong so|so luong|dem)(?: cac)? (?:tai khoan|nguoi dung|users?)(?: (?:trong he thong|cua he thong|hien tai|hien nay|la bao nhieu|la gi|dang hoat dong|bi khoa|admin|quan tri vien|nhan vien|thong thuong|user|vay|the))*[?.!]*$/u.test(plain)
      : /^(?:liet ke(?: danh sach)?|danh sach|ke ra|hien thi)(?: tat ca| toan bo)?(?: cac|nhung)? (?:tai khoan|nguoi dung|users?)(?: (?:trong he thong|cua he thong|hien tai|hien nay|hien co|dang hoat dong|bi khoa|admin|quan tri vien|nhan vien|nguoi dung thong thuong|thong thuong|user|nao|nhe|nha|voi))*[?.!]*$/u.test(plain),
    status: /\bbi khoa\b/u.test(plain) ? "LOCKED" as const : /\bdang hoat dong\b/u.test(plain) ? "ACTIVE" as const : undefined,
    role: /\b(admin|quan tri vien)\b/u.test(plain) ? "ADMIN" as const : /\b(nhan vien|thong thuong|user)\b/u.test(plain) ? "USER" as const : undefined,
  } : undefined;
  const shared = /\b(?:bao nhieu|may|so luong|tong so|dem)(?: cac)? (?:tai lieu|van ban|ho so) (?:dang |da |duoc )*chia se (?:ra )?(?:ben ngoai|ngoai|cong khai|public)[?.!]*$/u.test(plain);
  const category = parseDocumentCategoryCount(question);
  const system = parseSystemCatalogQuestion(question);
  const metadata = parseMetadataQuestion(question);
  const catalog = parseCatalogQuestion(question);
  const summary = requestsDocumentSummary(question);
  const general = !scoped && !system && !reference && subjects.length === 0 && !explicitDocumentQuestion(question);
  const intent: QueryIntent = socialReply(question) ? "social" : management ? "management" : accounts ? "accounts" : shared ? "shared_documents"
    : category ? "category_documents" : system && !scoped ? "system_catalog" : metadata && !general ? "metadata" : summary ? "summary"
      : catalog ? "document_catalog" : general ? "general" : "document_content";
  return { intent, subjects, reference, answerReference: refersToPreviousAnswer(question), account, category, system, metadata, catalog, summary, table: summary && requestsSummaryTable(question), agent: requiresDocumentAgent(question) };
}
