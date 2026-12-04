import { normalizeMetadata, parseMetadataQuestion } from "./metadataQuestions";
import { requestsDocumentSummary } from "./documentSummaryScope";
import { refersToPreviousAnswer, understandQuery } from "./queryUnderstanding";
import type { PlannedQuery } from "./SemanticConversationPlanner";
import type { RagInput } from "./types";

const count = "(?:co )?(?:bao nhieu|may|tong so|so luong|dem|so)";
const list = "(?:liet ke(?: danh sach)?|danh sach|ke ra|hien thi)(?: tat ca| toan bo)?(?: cac|nhung)?";
const documentEntity = "(?:tai lieu|van ban|ho so)";
const systemEntity = "(?:loai tai lieu|loai van ban|the loai|danh muc|phong ban|don vi)";
const systemLocation = "(?:trong he thong(?: nay)?|cua he thong(?: nay)?|tren he thong(?: nay)?|trong day|o day|tren day|trong nay|o trong day|o trong nay|tren (?:website|web)(?: nay)?|trong ung dung(?: nay)?)";
const qualifier = `(?:${systemLocation}|hien tai|hien nay|hien co|dang co|la bao nhieu|la gi|nao|vay|the|nhe|nha|a|voi|giup toi|giup minh|cho toi|cho minh)`;
const suffix = `(?: ${qualifier})*`;

/** Normalize the request frame, not names/conditions inside the request. Full
 * executor grammars below must still accept the result before bypassing AI. */
function databaseWording(question: string): string {
  const normalized = normalizeMetadata(question);
  const capabilityRequest = /^(?:(?:hay|vui long|lam on)\s+)*ban co the\b/u.test(normalized);
  let value = normalized.replace(/[?!.]+$/u, "").trim()
    .replace(/^(?:(?:hay|vui long|lam on|ban co the|hien tai|hien nay|trong he thong|he thong|tong cong)\s+)*/u, "")
    .replace(/^(?:(?:cho (?:toi|minh|em) biet|(?:toi|minh|em) muon biet)\s+)+/u, "");
  const view = value.match(/^(?:cho (?:toi|minh|em) (?:xem|xin|danh sach)|(?:toi|minh|em) muon xem|xem(?: (?:giup|ho) (?:toi|minh|em))?|liet ke(?: (?:giup|ho) (?:toi|minh|em))?|hien thi(?: cho (?:toi|minh|em))?|(?:xin|lay) danh sach|dua cho (?:toi|minh|em)|ke ra)(?: danh sach)?\s+(.+)$/u);
  if (view) {
    let body = view[1]!;
    if (capabilityRequest && new RegExp(`^(?:(?:cac|nhung|tat ca|toan bo) )?(?:${systemEntity}|${documentEntity})${suffix} khong$`, "u").test(body)) body = body.replace(/ khong$/u, "");
    // A request to inspect a field is not a request to list the documents.
    value = /\b(?:do ai|ai (?:dang|tai|tao)|phien ban (?:nao|gi)|dinh dang (?:nao|gi)|thuoc (?:phong ban|danh muc|loai) (?:nao|gi))\b/u.test(body)
      || new RegExp(`^(?:${count}) `, "u").test(body) ? body : `liet ke ${body}`;
  }
  value = value.replace(/^co (?:tat ca|tong cong) (?:bao nhieu|may) /u, "co bao nhieu ")
    .replace(/^(?:dem|thong ke)(?: (?:giup|ho) (?:toi|minh|em))? (?:so luong|tong so|so) /u, "co bao nhieu ")
    .replace(/^hien co (?:bao nhieu|may) /u, "co bao nhieu ")
    .replace(/^(?:co|hien co|gom|bao gom) (?:cac|nhung) /u, "liet ke cac ")
    .replace(/^(?:tat ca|toan bo)(?: cac)? /u, "liet ke cac ");
  // Postnominal questions, e.g. "phòng ban có bao nhiêu?" or "tài liệu
  // trong hệ thống gồm những gì?", are matched as a complete request.
  const entity = `(?:${systemEntity}|${documentEntity}|tai khoan|nguoi dung)`;
  const total = value.match(new RegExp(`^(${entity})(?: (dang hoat dong|ngung hoat dong|khong hoat dong|bi khoa))?(?: (${systemLocation}))? (?:hien co|dang co|co|gom|bao gom)(?: tat ca| tong cong)? (?:bao nhieu|may)(?: \\1)?${suffix}$`, "u"));
  if (total) value = `co bao nhieu ${total[1]}${total[2] ? ` ${total[2]}` : ""}${total[3] ? ` ${total[3]}` : ""}`;
  const enumeration = value.match(new RegExp(`^(${entity})(?: (${systemLocation}))? (?:co |gom |bao gom )?(?:nhung gi|nhung (?:\\1 )?nao|gom nhung gi)${suffix}$`, "u"));
  if (enumeration) value = `liet ke cac ${enumeration[1]}${enumeration[2] ? ` ${enumeration[2]}` : ""}`;
  return value;
}

/** A conservative, read-only lane for existing database executors. Unknown
 * qualifiers and mixed content requests keep semantic interpretation. */
export function databaseQuestion(input: RagInput): PlannedQuery | undefined {
  const plain = databaseWording(input.question);
  const structural = plain.replace(/["“][^"”]+["”]/gu, "");
  if (requestsDocumentSummary(input.question) || refersToPreviousAnswer(input.question)
    || /\b(?:so sanh|doi chieu|danh gia|tai sao|vi sao|phan tich|giai thich|sap xep|moi nhat|gan day|it nhat|nhieu nhat|lon hon|nho hon|gioi tinh|theo ngay|theo thang|trong thang|trong nam|tu ngay|den ngay|truoc ngay|sau ngay)\b/u.test(structural)
    || /\b(?:roi|sau do|dong thoi|va cho biet|va hay|va tom tat)\b/u.test(structural)) return undefined;
  let question = plain;
  let understood = understandQuery(question, input.filters);
  const direct = (): PlannedQuery => ({ question, filters: input.filters, understood, interpretationRoute: "database_lookup" });

  if (understood.intent === "accounts") return understood.account?.supported ? direct() : undefined;

  // System catalog aliases are recognized only as complete count/list requests,
  // never by replacing "danh mục" inside a document filter or a title.
  const systemPattern = new RegExp(`^(?:(?<operation>${count}|${list}|co|(?:co )?(?:cac|nhung)) )?(?<entity>${systemEntity})(?<qualifiers>(?: (?:dang hoat dong|ngung hoat dong|khong hoat dong|${qualifier}))*)$`, "u");
  const systemRequest = plain.match(systemPattern);
  if (!Object.keys(input.filters ?? {}).length && systemRequest?.groups) {
    const { operation, entity, qualifiers } = systemRequest.groups;
    const counted = operation && new RegExp(`^${count}$`, "u").test(operation);
    // Only validated system-location/courtesy words are omitted. Keeping them
    // after "loại tài liệu" can otherwise be mistaken for a document title.
    const status = /\b(?:ngung|khong) hoat dong\b/u.test(qualifiers!) ? " ngung hoat dong" : /\bdang hoat dong\b/u.test(qualifiers!) ? " dang hoat dong" : "";
    question = `${counted ? "co bao nhieu" : "liet ke cac"} ${entity === "danh muc" ? "loai tai lieu" : entity}${status}`;
    understood = understandQuery(question);
    return understood.intent === "system_catalog" ? direct() : undefined;
  }

  const sharingState = /^(?:co phai )?(?:tai lieu (?:nay|do)|no) (?:da |dang |duoc |co )*chia se(?: (?:ra )?(?:ben ngoai|ngoai|cong khai))?(?: (?:hay )?(?:chua|khong))?$/u.test(plain);
  if (sharingState) { question = plain; understood = understandQuery(question, input.filters); understood.reference = true; return direct(); }
  const sharedPattern = new RegExp(`^(?:${count}|${list}) ${documentEntity} (?:dang |da |duoc )*chia se (?:ra )?(?:ben ngoai|ngoai|cong khai|public)${suffix}$`, "u");
  if (sharedPattern.test(plain)) {
    understood.intent = "shared_documents";
    understood.catalog = { kind: new RegExp(`^${list} `, "u").test(plain) ? "list" : "count", subject: "" };
    return direct();
  }
  if (understood.intent === "category_documents") return direct();

  if (new RegExp(`^(?:${count}|${list}) ${documentEntity} (?:trong|thuoc) (?:danh muc|loai|the loai) .+$`, "u").test(plain)) {
    const metadata = parseMetadataQuestion(question, true);
    if (metadata?.criteria.category) { understood.intent = "metadata"; understood.metadata = metadata; }
  }

  if (understood.intent === "metadata" && understood.metadata) {
    if (["list", "count"].includes(understood.metadata.kind)
      && !new RegExp(`^(?:${count}|${list}) ${documentEntity}\\b`, "u").test(plain)) return undefined;
    if (understood.metadata.kind === "detail" && !/\b(?:ai (?:la nguoi |duoc )?(?:dang|tai|tao)|do ai|nguoi (?:dang|tai|tao)|thuoc (?:danh muc|loai|phong|don vi)|phien ban|dinh dang|duoi tep|loai tep|file type|loai (?:tai lieu|van ban)|the loai|danh muc|phong ban|don vi)\b/u.test(structural)) return undefined;
    const formats = new Set(structural.match(/\b(?:pdf|docx?|xlsx?|txt|md)\b/gu) ?? []);
    if (formats.size > 1 || understood.subjects.length > 1) return undefined;
    if (["list", "count"].includes(understood.metadata.kind) && understood.metadata.fields.length === 1 && understood.metadata.fields[0] === "file_type"
      && !new RegExp(`^(?:${count}|${list}) ${documentEntity}(?: (?:co )?dinh dang)? (?:pdf|docx?|xlsx?|txt|md)${suffix}$`, "u").test(plain)) return undefined;
    // Do not silently ignore a category filter that the metadata parser did not
    // capture. Likewise, pending/failed processing statuses need a separate API.
    if (understood.metadata.kind !== "detail" && /\b(?:trong|thuoc) danh muc\b/u.test(structural) && !understood.metadata.criteria.category) return undefined;
    if (/\b(?:processing|pending|failed|dang xu ly|that bai|chua xu ly)\b/u.test(structural)) return undefined;
    return direct();
  }
  if (understood.intent === "document_catalog" && understood.catalog) {
    const base = understood.catalog.subject ? plain.replace(/\s+(?:ve|co ten)\s+.+$/u, "") : plain;
    if (new RegExp(`^(?:${count}|${list}) ${documentEntity}${suffix}$`, "u").test(base)) return direct();
  }
  return undefined;
}
