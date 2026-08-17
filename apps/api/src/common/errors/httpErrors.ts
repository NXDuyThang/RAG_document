import { AppError } from "./AppError";

export class UnauthenticatedError extends AppError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHENTICATED", message);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "Insufficient permissions") {
    super(403, "FORBIDDEN", message);
  }
}
export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, "CONFLICT", message);
  }
}
export class TooManyRequestsError extends AppError {
  constructor() { super(429, "TOO_MANY_REQUESTS", "Too many login attempts"); }
}
