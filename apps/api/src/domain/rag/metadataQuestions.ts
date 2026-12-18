import type { MasterDataRepository } from "../masterData/types";
import type { UserRecord, UserRepository } from "../auth/types";
import type { SearchDocument } from "../search/types";
import type { PublicDocumentShareRepository } from "../publicShares/types";

export interface MetadataSources {
  publicShares?: Pick<PublicDocumentShareRepository, "findActiveByDocumentIds">;
  masterData: Pick<MasterDataRepository, "findCategoryById" | "findDepartmentById" | "listCategories" | "listDepartments">;
  users: Pick<UserRepository, "findById"> & Partial<Pick<UserRepository, "list">>;
}

type Field = "category" | "department" | "uploader" | "version" | "file_type";
export interface MetadataQuestion {
  fields: Field[];
  kind: "detail" | "list" | "count" | "values";
  subject: string;
  criteria: Partial<Record<Field, string>>;
  countField?: Field;
  reference?: boolean;
}

export function normalizeMetadata(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/gu, "").replace(/đ/giu, "d").toLocaleLowerCase("vi").replace(/\s+/gu, " ").trim();
}

export function isDocumentReference(question: string): boolean {
  return /\b(tai lieu (?:nay|tren|vua)|van ban (?:nay|tren)|(?:tai lieu|van ban) do(?=\s+(?:thuoc|co|noi|la|duoc|do)\b|[?!.]|$)|no (?:thuoc|do|co|noi)|con thoi han|con ai (?:dang|tai))\b/u.test(normalizeMetadata(question));
}

export function documentSubject(question: string): string {
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "");
  const code = plain.match(/\b[a-z][a-z0-9_-]*(?:[./-][a-z0-9_-]+)*[./-][0-9][a-z0-9_.-]*\b/u)?.[0];
  if (code) return code;
  const quoted = plain.match(/(?:tai lieu|van ban)\s+["“]([^"”]+)["”]/u)?.[1];
  if (quoted && !/\b(?:loai|the loai) (?:tai lieu|van ban)\s+["“]/u.test(plain)) return quoted;
  const explicit = plain.match(/(?:tai lieu|van ban)\s+(.+?)(?=\s+(?:thuoc|la (?:loai|the loai)|do|duoc|cua phong|cua don vi|co (?:noi dung|phien ban))|$)/u)?.[1];
  if (!explicit || /^(nay|do|tren|vua|nao|gi|thi|trong|cua|loai|thuoc|do|duoc|co|la|ve|toi|ma toi|pdf|docx?|xlsx?|txt|md|dang|dinh dang|nguoi (?:dang|tai|tao))(?:\s|$)/u.test(explicit)
    || /\b(loai|the loai) (?:tai lieu|van ban)\b/u.test(plain)) return "";
  return explicit.replace(/["“”']/gu, "").trim();
}

export function documentSubjects(question: string): string[] {
  const plain = normalizeMetadata(question);
  const codes = [...plain.matchAll(/\b[a-z][a-z0-9_-]*(?:[./-][a-z0-9_-]+)*[./-][0-9][a-z0-9_.-]*\b/gu)].map((match) => match[0]);
  if (codes.length) return [...new Set(codes)];
  const quoted = [...plain.matchAll(/["“]([^"”]+)["”]/gu)].map((match) => match[1]!);
  if (/\bso sanh\b/u.test(plain) && /\b(tai lieu|van ban)\b/u.test(plain) && quoted.length > 1) return [...new Set(quoted)];
  const subject = documentSubject(question);
  return subject ? [subject] : [];
}

export function asksDocumentContent(question: string): boolean {
  // Remove titles/codes and quoted labels before checking the requested operation.
  let plain = normalizeMetadata(question).replace(/["“][^"”]+["”]/gu, "");
  for (const subject of documentSubjects(question)) plain = plain.replace(subject, "");
  if (/\b(?:nop|gui|trinh|chuyen|phe duyet|tiep nhan|phu trach)\b.*\b(?:phong ban|don vi)\b/u.test(plain)) return true;
  if (/\b(noi dung|tom tat|dieu kien|thu tuc|huong dan|thoi han|buoc|bieu mau|dieu khoan|tien phat|muc phat|chi phi|le phi|quyen loi|nghia vu|quy dinh (?:ve|cua)|quy trinh thuc hien|giai thich)\b/u.test(plain)) return true;
  return /\bso sanh\b/u.test(plain) && !/\b(loai tai lieu|phong ban|nguoi dang|phien ban|dinh dang)\b/u.test(plain);
}

/** Counts documents assigned to a category, which is distinct from counting categories. */
export function parseDocumentCategoryCount(question: string): { category: string; explicit: boolean } | null {
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "").trimEnd();
  const filler = /(?:\s+(?:hien tai|hien nay|vay|the|tat ca))+$/u;
  const units = "(?:tai lieu|van ban|ho so)";
  const count = "(?:(?:bao nhieu|may)|(?:so luong|tong so|dem)(?: cac)?)";
  const marker = "(?:danh muc|nhom|loai)";
  const afterCount = plain.match(new RegExp(`\\b${count} ${units} ((?:(?:(?:nam|num) )?(?:trong|thuoc|o) )?${marker}(?: ${units})?|la) (.+)$`, "u"));
  const beforeCount = plain.replace(filler, "").match(new RegExp(`\\b${marker}(?: ${units})? (.+?)(?: hien tai| hien nay)? (?:co|chua|gom) (?:bao nhieu|may) ${units}$`, "u"));
  const raw = afterCount?.[2]?.replace(filler, "") ?? beforeCount?.[1];
  if (!raw) return null;
  const prefix = plain.slice(0, (afterCount ?? beforeCount)?.index ?? 0);
  if (/\b(tom tat|giai thich|phan tich|liet ke|so sanh|doi chieu|phong ban|don vi|nguoi dang|(?:trong|theo) (?:tai lieu|van ban|ho so))\b/u.test(prefix) || documentSubjects(prefix).length > 0 || isDocumentReference(prefix)) return null;
  const quoted = raw.match(/^(?:"([^"]+)"|“([^“”]+)”|'([^']+)'|‘([^‘’]+)’)$/u)?.slice(1).find(Boolean);
  // Leave mixed questions to the existing metadata and content routes.
  if (!quoted && (/^["“”'‘’]|["“”'‘’]$/u.test(raw) || /[,;?]|\b(?:cua phong|phong ban|do ai|nguoi dang|dinh dang|(?:trong|theo) (?:tai lieu|van ban|ho so)|va (?:tom tat|giai thich|phan tich|liet ke|(?:co )?bao nhieu|thuoc|do|(?:co )?noi dung))\b/u.test(raw))) return null;
  const category = (quoted ?? raw).trim();
  return category ? { category, explicit: !afterCount || afterCount[1] !== "la" } : null;
}

export interface SystemCatalogQuestion {
  entity: "category" | "department";
  kind: "count" | "list";
  status?: "ACTIVE" | "INACTIVE";
}

export function parseSystemCatalogQuestion(question: string): SystemCatalogQuestion | null {
  const plain = normalizeMetadata(question);
  // A workflow recipient/approver is document content, not the system directory.
  if (/\b(?:nop|gui|trinh|chuyen|phe duyet|tiep nhan|phu trach)\b.*\b(?:phong ban|don vi)\b/u.test(plain)) return null;
  if (isDocumentReference(question) || documentSubject(question) || asksDocumentContent(question) || /\b(thuoc|cua phong|nguoi dang|do ai|pdf|docx?|xlsx?|txt|md)\b/u.test(plain)) return null;
  const category = /\b(loai (?:tai lieu|van ban)|the loai)\b/u.test(plain)
    || (/\bdanh muc\b/u.test(plain) && !/\b(tai lieu|van ban|ho so)\b/u.test(plain) && !/\b(?:trong|thuoc|o) danh muc\b/u.test(plain));
  const entity = category ? "category" : /\b(phong ban|don vi)\b/u.test(plain) && !/\b(tai lieu|van ban)\b/u.test(plain) ? "department" : null;
  if (!entity || (entity === "category" && /\b(phong ban|don vi)\b/u.test(plain))) return null;
  const countedEntity = entity === "category" ? "(?:loai (?:tai lieu|van ban)|the loai|danh muc)" : "(?:phong ban|don vi)";
  const kind = new RegExp(`\\b(?:bao nhieu|may) ${countedEntity}\\b|\\b(?:so luong|tong so|dem)\\b`, "u").test(plain) ? "count"
    : /\b(nhung|cac|danh sach|liet ke|nao|gom)\b/u.test(plain) ? "list" : null;
  if (!kind) return null;
  const status = /\b(ngung hoat dong|khong hoat dong|vo hieu|inactive)\b/u.test(plain) ? "INACTIVE"
    : /\b(dang hoat dong|active)\b/u.test(plain) ? "ACTIVE" : undefined;
  return { entity, kind, ...(status ? { status } : {}) };
}

export function parseCategoryCatalogQuestion(question: string): "count" | "list" | null {
  const result = parseSystemCatalogQuestion(question);
  return result?.entity === "category" ? result.kind : null;
}

export function parseMetadataQuestion(question: string, includeContentFilters = false): MetadataQuestion | null {
  if (!includeContentFilters && asksDocumentContent(question)) return null;
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "").replace(isDocumentReference(question) ? /\b(tai lieu|van ban) do\b/u : /$^/u, "$1 nay");
  const fields: Field[] = [];
  if (/\b(loai (tai lieu|van ban|gi|nao)|the loai|danh muc|thuoc loai(?! (?:tep|file))|tai lieu loai)\b/u.test(plain)) fields.push("category");
  if (/\b(phong ban|don vi|thuoc phong|cua phong)\b/u.test(plain)) fields.push("department");
  if (/\b(ai (?:la nguoi |duoc )?(dang|tai|tao)|do ai|nguoi (dang|tai|tao)|duoc ai (dang|tai)|(?:do|duoc) .+ (dang|tai)(?: len)?)\b/u.test(plain)) fields.push("uploader");
  if (/\b(phien ban|version)\b/u.test(plain)) fields.push("version");
  if (/\b(dinh dang|duoi tep|loai tep|file type|pdf|docx?|xlsx?|txt|md)\b/u.test(plain)) fields.push("file_type");
  if (!fields.length) return null;
  const countsDocuments = /\b(?:(?:bao nhieu|may) (?:tai lieu|van ban|ho so|loai (?:tai lieu|van ban)|phong ban)|so luong|tong so|dem)\b/u.test(plain);
  if (!includeContentFilters && /\b(bao nhieu|may)\b/u.test(plain) && !countsDocuments && !fields.every((field) => field === "version" || field === "file_type")) return null;
  const kind = countsDocuments ? "count"
    : /\b(danh sach|liet ke|cac tai lieu|nhung tai lieu|tai lieu nao)\b/u.test(plain) ? "list"
      : /\b(nhung loai|cac loai|loai tai lieu nao|nhung phong ban|cac phong ban|nhung nguoi)\b/u.test(plain) ? "values" : "detail";
  const criteria: MetadataQuestion["criteria"] = {};
  const end = "(?=\\s+(?:va|thuoc|do|cua phong|cua don vi|co bao nhieu|co may|co nhung|co cac|la gi|la ai)|[,?;!]|$)";
  const patterns: [Field, RegExp][] = [
    ["category", new RegExp(`(?:thuoc (?:loai|the loai|danh muc)|(?:trong )?danh muc|loai tai lieu|the loai|tai lieu loai)\\s+(.+?)${end}`, "u")],
    ["department", new RegExp(`(?:phong ban|don vi|phong)\\s+(.+?)${end}`, "u")],
    ["uploader", new RegExp(`(?:do|duoc|nguoi (?:dang|tai|tao)(?: len)?(?: la)?)\\s+(.+?)(?:\\s+(?:dang|tai|tao)(?:\\s+len)?)?${end}`, "u")],
  ];
  for (const [field, pattern] of patterns) {
    const value = plain.match(pattern)?.[1]?.replace(/["“”']/gu, "").trim();
    if (value && (field === "department" || field === "uploader") && /^(?:cua )?(toi|minh|ban than toi)$/u.test(value)) criteria[field] = "toi";
    else if (value && !/^(nao|gi|ai|cac|nhung|bao nhieu|cua|tai lieu|ve|lien quan|trong|thuoc)(?:\s|$)/u.test(value)) criteria[field] = value;
  }
  if (fields.includes("file_type")) {
    const format = plain.replace(documentSubject(question) || /$^/u, "").match(/\b(pdf|docx?|xlsx?|txt|md)\b/u)?.[1];
    if (format && documentSubjects(question).length <= 1) criteria.file_type = format;
  }
  const subjects = documentSubjects(question);
  const subject = subjects.length === 1 ? subjects[0]! : "";
  // A quoted filter value is not the title of a document.
  const countField = /\b(?:bao nhieu|may) loai (?:tai lieu|van ban)\b/u.test(plain) ? "category"
    : /\b(?:bao nhieu|may) phong ban\b/u.test(plain) ? "department" : undefined;
  return { fields, kind, subject, criteria, ...(countField ? { countField } : {}), ...(isDocumentReference(question) ? { reference: true } : {}) };
}

export interface DocumentMetadata {
  document: SearchDocument;
  category?: string;
  department?: string;
  uploader?: string;
  version?: string;
  file_type?: string;
  search: Partial<Record<Field, string>>;
  identifiers?: Partial<Record<Field, string[]>>;
}

export async function loadDocumentMetadata(documents: SearchDocument[], sources?: MetadataSources): Promise<DocumentMetadata[]> {
  const categories = new Map<string, Promise<{ name: string; code: string } | null>>();
  const departments = new Map<string, Promise<{ name: string; code: string } | null>>();
  const users = new Map<string, Promise<{ display_name: string; username?: string } | null>>();
  return Promise.all(documents.map(async (document) => {
    if (sources && document.category_id && !categories.has(document.category_id)) categories.set(document.category_id, sources.masterData.findCategoryById(document.category_id));
    if (sources && document.department_id && !departments.has(document.department_id)) departments.set(document.department_id, sources.masterData.findDepartmentById(document.department_id));
    if (sources && document.created_by && !users.has(document.created_by)) users.set(document.created_by, sources.users.findById(document.created_by));
    const [category, department, uploader] = await Promise.all([categories.get(document.category_id ?? ""), departments.get(document.department_id ?? ""), users.get(document.created_by ?? "")]);
    return { document, category: category?.name, department: department?.name, uploader: uploader?.display_name, version: document.version, file_type: document.file_type, identifiers: {
      category: category ? [category.name, category.code].map(normalizeMetadata) : undefined,
      department: department ? [department.name, department.code, department.name.replace(/^(?:phòng ban|phòng|đơn vị)\s+/iu, "")].map(normalizeMetadata) : undefined,
      uploader: uploader ? [uploader.display_name, uploader.username ?? ""].filter(Boolean).map(normalizeMetadata) : undefined,
      file_type: document.file_type ? [normalizeMetadata(document.file_type)] : undefined,
      version: document.version ? [normalizeMetadata(document.version)] : undefined,
    }, search: {
      category: category ? normalizeMetadata(`${category.name} ${category.code}`) : undefined,
      department: department ? normalizeMetadata(`${department.name} ${department.code}`) : undefined,
      uploader: uploader ? normalizeMetadata(`${uploader.display_name} ${uploader.username ?? ""}`) : undefined,
      file_type: document.file_type ? normalizeMetadata(document.file_type) : undefined,
      version: document.version ? normalizeMetadata(document.version) : undefined,
    } };
  }));
}

export function matchesMetadata(row: DocumentMetadata, intent: MetadataQuestion, actor?: Pick<UserRecord, "id" | "department_id">): boolean {
  const title = normalizeMetadata(row.document.title);
  const code = normalizeMetadata(row.document.document_code ?? "");
  return (!intent.subject || code === intent.subject || title === intent.subject || (!/[./-]\d/u.test(intent.subject) && title.includes(intent.subject))) && Object.entries(intent.criteria).every(([field, value]) => {
    if (value === "toi" && field === "uploader") return Boolean(actor && row.document.created_by === actor.id);
    if (value === "toi" && field === "department") return Boolean(actor?.department_id && row.document.department_id === actor.department_id);
    if (row.identifiers?.[field as Field]) return row.identifiers[field as Field]!.includes(value);
    const tokens = row.search[field as Field]?.split(/\s+/u) ?? [];
    return value.split(/\s+/u).every((term) => tokens.includes(term));
  });
}

const labels: Record<Field, string> = { category: "Loại tài liệu", department: "Phòng ban", uploader: "Người đăng", version: "Phiên bản", file_type: "Định dạng" };
export function metadataAnswer(rows: DocumentMetadata[], intent: MetadataQuestion): string {
  if (intent.kind === "count" && intent.countField) {
    const field = intent.countField;
    const ids = rows.map((row) => field === "category" ? row.document.category_id : row.document.department_id).filter(Boolean);
    return `Có ${new Set(ids).size} ${field === "category" ? "loại tài liệu" : "phòng ban"} trong các tài liệu phù hợp bạn được phép xem.`;
  }
  if (intent.kind === "count") return `Có ${rows.length} tài liệu phù hợp bạn được phép xem.`;
  if (!rows.length) return intent.kind === "list" ? "Tìm thấy 0 tài liệu." : "Không tìm thấy tài liệu phù hợp trong phạm vi bạn được phép xem.";
  if (intent.kind === "values") return intent.fields.map((field) => {
    const values = [...new Set(rows.map((row) => row[field]).filter((value): value is string => Boolean(value)))];
    return `${labels[field]}: ${values.length ? values.join(", ") : "chưa có thông tin trong dữ liệu"}.`;
  }).join("\n");
  return (intent.kind === "list" ? `Tìm thấy ${rows.length} tài liệu.\n` : "") + rows.slice(0, 30).map((row) => `${row.document.title}${row.document.document_code ? ` (${row.document.document_code})` : ""}: ${intent.fields.map((field) => `${labels[field]}: ${row[field] ?? "chưa có thông tin trong dữ liệu"}`).join("; ")}.`).join("\n") + (rows.length > 30 ? `\nHiển thị 30 trong ${rows.length} tài liệu phù hợp.` : "");
}
