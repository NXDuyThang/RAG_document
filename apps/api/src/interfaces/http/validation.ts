import { RequestHandler } from "express";
import { z, ZodType } from "zod";
import { ValidationError } from "../../common/errors/AppError";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId");
const username = z.string().trim().toLowerCase().min(3).max(64).regex(/^[a-z0-9._-]+$/);
const password = z.string().min(8).max(128);
const email = z.string().trim().email();
const role = z.enum(["ADMIN", "USER"]);

export const schemas = {
  login: z.strictObject({ username, password }),
  createUser: z.strictObject({ username, password, display_name: z.string().trim().min(1).max(200), email: email.optional(), role, department_id: objectId.optional() }),
  updateUser: z.strictObject({ display_name: z.string().trim().min(1).max(200).optional(), email: email.nullable().optional(), role: role.optional(), department_id: objectId.nullable().optional(), password: password.optional() }).refine((value) => Object.keys(value).length > 0, "At least one field is required"),
  status: z.strictObject({ status: z.enum(["ACTIVE", "LOCKED"]) }),
  userId: z.object({ userId: objectId }),
  listUsers: z.strictObject({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), department_id: objectId.optional(), status: z.enum(["ACTIVE", "LOCKED"]).optional(), query: z.string().trim().max(200).optional() }),
};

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
