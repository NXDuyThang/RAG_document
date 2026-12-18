export type ErrorDetail = Record<string, unknown>;

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, new.target);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: ErrorDetail[]) {
    super(400, "VALIDATION_ERROR", message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(404, "NOT_FOUND", message);
  }
}

export class InternalServerError extends AppError {
  constructor() {
    super(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred");
  }
}

function isMalformedJsonError(
  error: unknown,
): error is Error & { status: number; type: string } {
  if (!(error instanceof SyntaxError)) {
    return false;
  }

  const candidate = error as Error & { status?: unknown; type?: unknown };
  return candidate.status === 400 && candidate.type === "entity.parse.failed";
}

export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (isMalformedJsonError(error)) {
    return new ValidationError("Request body contains invalid JSON");
  }

  if (error instanceof Error && "type" in error) {
    if (error.type === "entity.too.large") return new AppError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
    if (error.type === "encoding.unsupported" || error.type === "charset.unsupported") {
      return new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "Unsupported request encoding");
    }
  }

  return new InternalServerError();
}
