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
  constructor(message = "Too many login attempts", readonly retryAfterSeconds?: number) { super(429, "TOO_MANY_REQUESTS", message); }
}
export class PayloadTooLargeError extends AppError { constructor(message = "Uploaded file is too large") { super(413, "PAYLOAD_TOO_LARGE", message); } }
export class UnsupportedMediaTypeError extends AppError { constructor(message = "Unsupported file type") { super(415, "UNSUPPORTED_MEDIA_TYPE", message); } }
export class DependencyUnavailableError extends AppError { constructor(message = "A required dependency is unavailable") { super(503, "DEPENDENCY_UNAVAILABLE", message); } }
