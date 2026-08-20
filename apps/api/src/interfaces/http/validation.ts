import { RequestHandler } from "express";
import { z, ZodType } from "zod";
import { ValidationError } from "../../common/errors/AppError";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");
const username = z.string().trim().toLowerCase().min(3).max(64).regex(/^[a-z0-9._-]+$/);
const password = z.string().min(8).max(128);
const email = z.string().trim().email();
const role = z.enum(["ADMIN", "USER"]);
const masterStatus = z.enum(["ACTIVE", "INACTIVE"]);
const departmentCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/);
const categoryCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,50}$/);
const documentStatus = z.enum(["PENDING", "PROCESSING", "READY", "FAILED"]);
const fileType = z.enum(["PDF", "DOCX", "DOC", "XLSX"]);
const accessLevel = z.enum(["PUBLIC", "DEPARTMENT", "RESTRICTED"]);
const multipartIdList = z.preprocess((value) => value === undefined ? [] : (Array.isArray(value) ? value : String(value).split(",")).filter(Boolean), z.array(objectId).max(100));

export const schemas = {
  emptyQuery: z.strictObject({}),
  login: z.strictObject({ username, password }),
  createUser: z.strictObject({ username, password, display_name: z.string().trim().min(1).max(200), email: email.optional(), role, department_id: objectId.optional() }),
  updateUser: z.strictObject({ display_name: z.string().trim().min(1).max(200).optional(), email: email.nullable().optional(), role: role.optional(), department_id: objectId.nullable().optional(), password: password.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  status: z.strictObject({ status: z.enum(["ACTIVE", "LOCKED"]) }),
  userId: z.object({ userId: objectId }),
  listUsers: z.strictObject({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), department_id: objectId.optional(), status: z.enum(["ACTIVE", "LOCKED"]).optional(), query: z.string().trim().max(200).optional() }),
  departmentId: z.object({ departmentId: objectId }),
  categoryId: z.object({ categoryId: objectId }),
  listDepartments: z.strictObject({ status: masterStatus.optional() }),
  listCategories: z.strictObject({ status: masterStatus.optional() }),
  createDepartment: z.strictObject({ name: z.string().trim().min(1).max(200), code: departmentCode, parent_id: objectId.optional() }),
  updateDepartment: z.strictObject({ name: z.string().trim().min(1).max(200).optional(), parent_id: objectId.nullable().optional(), status: masterStatus.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  createCategory: z.strictObject({ name: z.string().trim().min(1).max(200), code: categoryCode, description: z.string().trim().max(1000).optional() }),
  updateCategory: z.strictObject({ name: z.string().trim().min(1).max(200).optional(), description: z.string().trim().max(1000).nullable().optional(), status: masterStatus.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  documentId: z.object({ documentId: objectId }),
  listDocuments: z.strictObject({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), query: z.string().trim().max(300).optional(), department_id: objectId.optional(), category_id: objectId.optional(), status: documentStatus.optional(), file_type: fileType.optional() }),
  uploadDocument: z.strictObject({ title: z.string().trim().min(1).max(300), document_code: z.string().trim().max(100).optional().transform(v => v === "" ? undefined : v), description: z.string().trim().max(2000).optional().transform(v => v === "" ? undefined : v), category_id: objectId, department_id: objectId, access_level: accessLevel, allowed_department_ids: multipartIdList, allowed_user_ids: multipartIdList, version: z.string().trim().max(50).optional().transform(v => v === "" ? undefined : v) }),
  updateDocument: z.strictObject({ document_code: z.string().trim().max(100).optional().transform(v => v === "" ? undefined : v), title: z.string().trim().min(1).max(300).optional(), description: z.string().trim().max(2000).nullable().optional().transform(v => v === "" ? undefined : v), category_id: objectId.optional(), department_id: objectId.optional(), access_level: accessLevel.optional(), allowed_department_ids: z.array(objectId).max(100).optional(), allowed_user_ids: z.array(objectId).max(100).optional(), version: z.string().trim().max(50).nullable().optional().transform(v => v === "" ? undefined : v) }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
};

export const createRelationSchema = z.strictObject({
  target_document_id: objectId,
  relation_type: z.enum(["REFERENCES", "ATTACHMENT", "REPLACES", "RELATED"]),
  note: z.string().trim().max(1000).optional()
});

export const listRelationsQuerySchema = z.strictObject({
  direction: z.enum(["OUTGOING", "INCOMING", "BOTH"]).default("BOTH")
});

declare global {
  // Express request fields are extended with parsed, trusted input.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { validated?: unknown } }
}
export function validate(source: "body" | "params" | "query", schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) return next(new ValidationError("Request validation failed", result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))));
    req.validated = result.data;
    next();
  };
}
