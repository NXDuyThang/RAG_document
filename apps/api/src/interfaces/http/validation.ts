import { RequestHandler } from "express";
import { z, ZodType } from "zod";
import { FILE_TYPES, MAX_BULK_USERS } from "@document-rag/contracts";
import { ValidationError } from "../../common/errors/AppError";
import { env } from "../../config/env";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");
const username = z.string().trim().toLowerCase().min(3).max(64).regex(/^[a-z0-9._-]+$/);
const password = z.string().min(8).max(128);
const loginIdentifier = z.string().trim().toLowerCase().min(3).max(254).regex(/^\S+$/);
const loginPassword = z.string().min(1).max(128);
const currentProfilePassword = z.string().max(128).transform((value) => value.trim()).pipe(z.string().min(1).max(128));
const newProfilePassword = z.string().max(128).transform((value) => value.replace(/\s/gu, "")).pipe(z.string().min(6).max(128));
const email = z.string().trim().email();
const role = z.enum(["ADMIN", "USER"]);
const createUser = z.strictObject({ username, password, display_name: z.string().trim().min(1).max(200), email: email.optional(), role, department_id: objectId.optional() });
const masterStatus = z.enum(["ACTIVE", "INACTIVE"]);
const departmentCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/);
const categoryCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,50}$/);
const documentStatus = z.enum(["PENDING", "PROCESSING", "READY", "FAILED", "PENDING_REVIEW", "REJECTED", "WITHDRAWN"]);
const fileType = z.enum(FILE_TYPES);
const queryFileTypes = z.preprocess(
  (value) => value === undefined ? undefined : (Array.isArray(value) ? value : String(value).split(",")),
  z.array(fileType).min(1).max(FILE_TYPES.length).transform((values) => [...new Set(values)]).optional(),
);
const accessLevel = z.enum(["PUBLIC", "DEPARTMENT", "RESTRICTED"]);
const optionalProfileText = (max: number) => z.string().trim().max(max).optional().transform((value) => value === "" ? undefined : value);
const profileImage = z.string()
  .max(Math.ceil(env.NKS_PROFILE_IMAGE_MAX_BYTES * 4 / 3) + 128)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/u, "Invalid profile image")
  .refine((value) => {
    const encoded = value.slice(value.indexOf(",") + 1);
    const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
    return Math.floor(encoded.length * 3 / 4) - padding <= env.NKS_PROFILE_IMAGE_MAX_BYTES;
  }, "Profile image exceeds configured size limit");
const multipartIdList = z.preprocess((value) => value === undefined ? [] : (Array.isArray(value) ? value : String(value).split(",")).filter(Boolean), z.array(objectId).max(100));
const structuredElementStyle = z.strictObject({
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  alignment: z.enum(["left", "center", "right", "justify"]).optional(),
  fontSize: z.number().int().min(8).max(72).optional(),
  lineSpacing: z.number().finite().min(0.5).max(5).optional(),
  spaceBefore: z.number().finite().min(0).max(144).optional(),
  spaceAfter: z.number().finite().min(0).max(144).optional(),
  indentLeft: z.number().finite().min(-144).max(720).optional(),
  indentRight: z.number().finite().min(-144).max(720).optional(),
  firstLineIndent: z.number().finite().min(-144).max(144).optional(),
});
const structuredTextRun = z.strictObject({ text: z.string().min(1).max(100_000), bold: z.boolean().optional(), italic: z.boolean().optional(), underline: z.boolean().optional() });
const structuredTableCell = z.strictObject({
  text: z.string().max(20_000), row: z.number().int().min(1).max(100_000), column: z.number().int().min(1).max(50_000),
  rowspan: z.number().int().min(1).max(10_000).optional(), colspan: z.number().int().min(1).max(10_000).optional(),
  is_header: z.boolean().optional(), address: z.string().max(30).optional(), formula: z.string().max(20_000).optional(),
  value: z.union([z.string().max(20_000), z.number().finite(), z.boolean(), z.null()]).optional(),
  style: structuredElementStyle.optional(),
});
const normalizedTableHeader = z.strictObject({ column: z.number().int().min(0).max(49_999), text: z.string().max(20_000) });
const normalizedTableCell = z.strictObject({
  column: z.number().int().min(0).max(49_999), text: z.string().max(20_000),
  rowspan: z.number().int().min(1).max(10_000), colspan: z.number().int().min(1).max(10_000),
  style: structuredElementStyle.optional(),
});
const normalizedTableContext = z.strictObject({
  label: z.string().min(1).max(100), text: z.string().max(20_000), name: z.string().max(20_000).optional(), code: z.string().max(500).optional(),
});
const normalizedTableRow = z.strictObject({
  id: z.string().trim().min(1).max(200), type: z.enum(["group_header", "data"]), page: z.number().int().min(1).max(100_000),
  source_element_id: z.string().trim().min(1).max(200), source_row_index: z.number().int().min(0).max(1_000_000),
  cells: z.array(normalizedTableCell).max(50_000), raw_cells: z.array(z.string().max(20_000)).max(50_000),
  normalization_status: z.enum(["normalized", "needs_review"]), context: normalizedTableContext.optional(),
});
const structuredElement = z.strictObject({
  id: z.string().trim().min(1).max(200),
  type: z.enum(["heading", "paragraph", "table", "list", "image"]),
  order: z.number().int().min(0).max(100_000),
  text: z.string().max(100_000).optional(),
  runs: z.array(structuredTextRun).max(10_000).optional(),
  bbox: z.tuple([z.number().finite(), z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
  source_bboxes: z.array(z.tuple([z.number().finite(), z.number().finite(), z.number().finite(), z.number().finite()])).max(10_000).optional(),
  line_id: z.string().trim().min(1).max(200).optional(), source_line_ids: z.array(z.string().trim().min(1).max(200)).max(10_000).optional(),
  region_id: z.string().trim().min(1).max(200).optional(), column_index: z.number().int().min(0).max(100).optional(),
  rows: z.array(z.array(z.string().max(20_000)).min(1).max(50)).min(1).max(500).optional(),
  cells: z.array(z.array(structuredTableCell).max(50)).max(500).optional(),
  headers: z.array(normalizedTableHeader).max(50_000).optional(), normalized_rows: z.array(normalizedTableRow).max(500_000).optional(),
  source_element_ids: z.array(z.string().trim().min(1).max(200)).max(10_000).optional(),
  page_from: z.number().int().min(1).max(100_000).optional(), page_to: z.number().int().min(1).max(100_000).optional(),
  normalization_status: z.enum(["normalized", "needs_review"]).optional(),
  heading_level: z.number().int().min(1).max(10).optional(), heading_number: z.string().max(100).optional(), heading_title: z.string().max(500).optional(),
  list_level: z.number().int().min(1).max(20).optional(), list_marker: z.string().max(20).optional(), caption: z.string().max(1_000).optional(),
  media_ref: z.string().regex(/^(?:docx-[A-Za-z0-9_-]+|pdf-page-[1-9]\d{0,5})$/u).max(500).optional(),
  media_type: z.enum(["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "image/tiff"]).optional(), ocr_applied: z.boolean().optional(),
  source_type: z.enum(["document", "spreadsheet"]).optional(), sheet_name: z.string().max(200).optional(), range: z.string().max(100).optional(),
  row_from: z.number().int().min(1).max(1_048_576).optional(), row_to: z.number().int().min(1).max(1_048_576).optional(),
  column_from: z.number().int().min(1).max(16_384).optional(), column_to: z.number().int().min(1).max(16_384).optional(),
  style: structuredElementStyle.optional(),
}).superRefine((value, context) => {
  if (value.type === "table" && !value.rows) context.addIssue({ code: z.ZodIssueCode.custom, path: ["rows"], message: "Table rows are required" });
  if (value.type !== "table" && value.type !== "image" && value.text === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["text"], message: "Element text is required" });
  if (value.runs && value.runs.map((run) => run.text).join("") !== value.text) context.addIssue({ code: z.ZodIssueCode.custom, path: ["runs"], message: "Text runs must concatenate to element text" });
});
const structuredDocument = z.strictObject({
  documentId: objectId,
  type: z.literal("structured_document"),
  parserVersion: z.string().trim().min(1).max(100),
  revision: z.number().int().min(0).optional(),
  pages: z.array(z.strictObject({
    pageNumber: z.number().int().min(1).max(100_000),
    width: z.number().finite().positive().max(100_000),
    height: z.number().finite().positive().max(100_000),
    elements: z.array(structuredElement).max(5_000),
  })).min(1).max(1_000),
});

const documentValidity = z.strictObject({
  from: z.iso.date().nullable(),
  until: z.iso.date().nullable()
}).refine(v => Boolean(v.from || v.until) && (!v.from || !v.until || v.from <= v.until),
  "Ngày hết hạn phải từ ngày có hiệu lực trở đi");

export const schemas = {
  emptyQuery: z.strictObject({}),
  documentPreviewQuery: z.strictObject({ purpose: z.literal("reading").optional() }),
  adminMetrics: z.strictObject({ days: z.enum(["7", "30", "365"]).default("30").transform((value) => Number(value) as 7 | 30 | 365) }),
  login: z.strictObject({ username: loginIdentifier, password: loginPassword }),
  nksProfileUpdate: z.strictObject({ firstname: optionalProfileText(100), lastname: optionalProfileText(100), intro: optionalProfileText(2000), phone: optionalProfileText(30), gender: z.string().trim().pipe(z.enum(["", "0", "1", "male", "female"])).optional().transform((value) => value === "" ? undefined : value), website: optionalProfileText(500), dob: optionalProfileText(30), pob: optionalProfileText(300), id_number: optionalProfileText(50), id_date: optionalProfileText(30), id_place: optionalProfileText(300), province: optionalProfileText(100), administrative: optionalProfileText(100) }).refine((value) => Object.values(value).some((item) => item !== undefined), "At least one field is required"),
  nksPasswordUpdate: z.strictObject({ old_password: currentProfilePassword, password: newProfilePassword, password_confirmation: newProfilePassword }).refine((value) => value.password === value.password_confirmation, { path: ["password_confirmation"], message: "Passwords do not match" }),
  nksAvatarUpdate: z.strictObject({ avatar: profileImage }),
  nksCccdUpdate: z.strictObject({ front: profileImage, back: profileImage, number: optionalProfileText(50), date: optionalProfileText(30), place: optionalProfileText(300) }),
  createUser,
  bulkCreateUsers: z.strictObject({ users: z.array(createUser).min(1).max(MAX_BULK_USERS) }),
  updateUser: z.strictObject({ display_name: z.string().trim().min(1).max(200).optional(), email: email.nullable().optional(), role: role.optional(), department_id: objectId.nullable().optional(), password: password.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  status: z.strictObject({ status: z.enum(["ACTIVE", "LOCKED"]) }),
  userId: z.object({ userId: objectId }),
  listUsers: z.strictObject({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), department_id: objectId.optional(), role: role.optional(), status: z.enum(["ACTIVE", "LOCKED"]).optional(), query: z.string().trim().max(200).optional(), sort_by: z.enum(["display_name", "last_activity_at"]).default("last_activity_at"), sort_order: z.enum(["asc", "desc"]).default("desc") }),
  departmentId: z.object({ departmentId: objectId }),
  categoryId: z.object({ categoryId: objectId }),
  listDepartments: z.strictObject({ status: masterStatus.optional() }),
  listCategories: z.strictObject({ status: masterStatus.optional() }),
  createDepartment: z.strictObject({ name: z.string().trim().min(1).max(200), code: departmentCode, parent_id: objectId.optional() }),
  updateDepartment: z.strictObject({ name: z.string().trim().min(1).max(200).optional(), parent_id: objectId.nullable().optional(), status: masterStatus.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  createCategory: z.strictObject({ name: z.string().trim().min(1).max(200), code: categoryCode, description: z.string().trim().max(1000).optional() }),
  updateCategory: z.strictObject({ name: z.string().trim().min(1).max(200).optional(), description: z.string().trim().max(1000).nullable().optional(), status: masterStatus.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  documentId: z.object({ documentId: objectId }),
  documentMedia: z.object({ documentId: objectId, mediaRef: z.string().regex(/^(?:docx-[A-Za-z0-9_-]+|pdf-page-[1-9]\d{0,5})$/u).max(500) }),
  publicShareToken: z.object({ shareToken: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/u, "Invalid public share token") }),
  publicShareMedia: z.object({ shareToken: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/u, "Invalid public share token"), mediaRef: z.string().regex(/^(?:docx-[A-Za-z0-9_-]+|pdf-page-[1-9]\d{0,5})$/u).max(500) }),
  publicShareOptions: z.strictObject({ approve_publication: z.literal(true), expected_updated_at: z.iso.datetime(), expected_share_id: objectId.optional(), allow_download: z.boolean().default(false), allow_original_view: z.boolean().optional(), allow_audio: z.boolean().default(false), allow_audio_download: z.boolean().default(false), expires_at: z.coerce.date().optional() }).refine((value) => !value.allow_audio_download || value.allow_audio, { path: ["allow_audio_download"], message: "Audio download requires audio playback permission" }).refine((value) => !value.expires_at || value.expires_at.getTime() > Date.now(), { path: ["expires_at"], message: "expires_at must be in the future" }),
  listDocuments: z.strictObject({ personal_view: z.enum(["bookmarks", "following"]).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), query: z.string().trim().max(300).optional(), search_by: z.enum(["title", "title_or_code"]).optional(), department_id: objectId.optional(), category_id: objectId.optional(), status: documentStatus.optional(), file_type: fileType.optional(), file_types: queryFileTypes, access_level: accessLevel.optional(), created_from: z.coerce.date().optional(), created_to: z.coerce.date().optional(), sort_by: z.enum(["updated_at", "created_at", "title"]).default("updated_at"), sort_order: z.enum(["asc", "desc"]).default("desc") })
    .refine((value) => !value.created_from || !value.created_to || value.created_from <= value.created_to, { path: ["created_to"], message: "created_to must be on or after created_from" })
    .refine((value) => !(value.file_type && value.file_types), { path: ["file_types"], message: "Use either file_type or file_types, not both" }),
  recentlyOpened: z.strictObject({ limit: z.coerce.number().int().min(1).max(20).default(8) }),
  search: z.strictObject({ query: z.string().trim().min(1).max(1000), mode: z.enum(["KEYWORD", "SEMANTIC", "HYBRID"]).default("HYBRID"), department_id: objectId.optional(), category_id: objectId.optional(), file_type: fileType.optional(), file_types: queryFileTypes, page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) })
    .refine((value) => !(value.file_type && value.file_types), { path: ["file_types"], message: "Use either file_type or file_types, not both" }),
  ragQuery: z.strictObject({
    question: z.string().trim().min(1),
    session_id: z.string().trim().min(1).max(100).optional(),
    context_chat_id: objectId.optional(),
    filters: z.strictObject({
      department_id: objectId.optional(),
      category_id: objectId.optional(),
      document_ids: z.array(objectId).max(50).optional(),
    }).optional(),
  }).refine((value) => !value.context_chat_id || Boolean(value.session_id), { path: ["session_id"], message: "session_id is required with context_chat_id" }),
  listChats: z.strictObject({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), session_id: z.string().trim().min(1).max(100).optional(), user_id: objectId.optional() }),
  chatId: z.object({ chatId: objectId }),
  feedback: z.strictObject({ chat_id: objectId, rating: z.enum(["HELPFUL", "NOT_HELPFUL"]), reason: z.enum(["WRONG_SOURCE", "MISSING_INFORMATION", "IRRELEVANT", "OTHER"]).optional(), comment: z.string().trim().max(2000).optional() }).superRefine((value, context) => {
    if (value.rating === "NOT_HELPFUL" && !value.reason) context.addIssue({ code: z.ZodIssueCode.custom, path: ["reason"], message: "Reason is required for NOT_HELPFUL feedback" });
    if (value.rating === "HELPFUL" && value.reason) context.addIssue({ code: z.ZodIssueCode.custom, path: ["reason"], message: "Reason is only valid for NOT_HELPFUL feedback" });
    if (value.reason === "OTHER" && !value.comment) context.addIssue({ code: z.ZodIssueCode.custom, path: ["comment"], message: "Comment is required when reason is OTHER" });
  }),
  documentFileRevision: z.strictObject({ documentId: objectId, fileRevision: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER) }),
  compareVersions: z.strictObject({
    from: z.string().regex(/^\d{1,9}$/).transform(Number),
    to: z.string().regex(/^\d{1,9}$/).transform(Number)
  }).refine(v => v.from !== v.to, "Chọn hai phiên bản khác nhau"),
  uploadDocumentVersion: z.strictObject({ version: z.string().trim().min(1).max(50), expected_updated_at: z.iso.datetime() }),
  listSubmissions: z.strictObject({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), status: documentStatus.optional(), query: z.string().trim().max(200).optional(), department_id: objectId.optional(), sender: z.string().trim().max(200).optional() }),
  editSubmission: z.strictObject({ expected_updated_at: z.iso.datetime(), title: z.string().trim().min(1).max(300), document_code: z.string().trim().max(100).optional().transform(v => v === "" ? undefined : v), description: z.string().trim().max(2000).optional(), category_id: objectId, department_id: objectId, access_level: accessLevel }),
  reviewSubmission: z.strictObject({ expected_updated_at: z.iso.datetime(), decision: z.enum(["APPROVED", "REJECTED"]), reason: z.string().trim().max(2000).optional(), access_level: accessLevel.optional(), allowed_department_ids: z.array(objectId).max(100).optional(), allowed_user_ids: z.array(objectId).max(100).optional() }).refine(input => input.decision !== "REJECTED" || Boolean(input.reason), { message: "Cần ghi lý do từ chối", path: ["reason"] }),
  withdrawSubmission: z.strictObject({ expected_updated_at: z.iso.datetime() }),
  uploadDocument: z.strictObject({ title: z.string().trim().min(1).max(300), document_code: z.string().trim().min(1).max(100).optional(), description: z.string().trim().max(2000).optional().transform(v => v === "" ? undefined : v), category_id: objectId, department_id: objectId, access_level: accessLevel, allowed_department_ids: multipartIdList, allowed_user_ids: multipartIdList, version: z.string().trim().max(50).optional().transform(v => v === "" ? undefined : v) }),
  updateDocument: z.strictObject({ validity: documentValidity.nullable().optional(), document_code: z.string().trim().max(100).optional().transform(v => v === "" ? undefined : v), title: z.string().trim().min(1).max(300).optional(), description: z.string().trim().max(2000).nullable().optional().transform(v => v === "" ? undefined : v), category_id: objectId.optional(), department_id: objectId.optional(), access_level: accessLevel.optional(), allowed_department_ids: z.array(objectId).max(100).optional(), allowed_user_ids: z.array(objectId).max(100).optional(), version: z.string().trim().max(50).nullable().optional().transform(v => v === "" ? undefined : v) }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  updateStructuredDocument: z.strictObject({ expected_revision: z.number().int().min(0), structured_document: structuredDocument }),
  documentSpeech: z.strictObject({ text: z.string().trim().min(1).max(env.DOCUMENT_AUDIO_MAX_INPUT_CHARS), voice_id: z.string().trim().regex(/^[A-Za-z0-9_-]{1,128}$/u).optional() }),
};

export const createRelationSchema = z.strictObject({
  target_document_id: objectId.optional().nullable(),
  target_url: z.string().trim().url().max(2000).refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  }, "target_url chỉ hỗ trợ HTTP hoặc HTTPS").optional().nullable(),
  relation_type: z.enum(["REFERENCES", "ATTACHMENT", "REPLACES", "RELATED"]),
  note: z.string().trim().max(1000).optional()
  ,target_element_id: z.string().trim().min(1).max(200).optional().nullable()
}).refine((data) => Boolean(data.target_document_id) !== Boolean(data.target_url), {
  message: "Phải cung cấp đúng một trong target_document_id hoặc target_url",
  path: ["target_document_id"]
});

export const listRelationsQuerySchema = z.strictObject({
  direction: z.enum(["OUTGOING", "INCOMING", "BOTH"]).default("BOTH")
});

declare global {
  // Express request fields are extended with parsed, trusted input.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { validated?: unknown } }
}
export const resubmitDocument = schemas.editSubmission.extend({ document_code: z.string().trim().min(1).max(100).optional() });

export const adminDocumentUpload = schemas.uploadDocument.extend({
  valid_until: z.iso.date().optional()
}).transform(({ valid_until, ...fields }) => ({
  ...fields,
  validity: valid_until ? { from: null, until: valid_until ?? null } : null
})).refine(v => !v.validity || documentValidity.safeParse(v.validity).success, "Khoảng hiệu lực không hợp lệ");

export function validate(source: "body" | "params" | "query", schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) return next(new ValidationError("Request validation failed", result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))));
    req.validated = result.data;
    next();
  };
}
