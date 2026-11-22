import type { ErrorResponse } from "@document-rag/contracts";
import { NextFunction, Request, Response } from "express";
import { normalizeError } from "../errors/AppError";
import { TooManyRequestsError } from "../errors/httpErrors";
import { env } from "../../config/env";
import { getRequestId, safeRequestPath } from "./requestLogger";

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  void _next;
  const appError = normalizeError(error);
  if (error instanceof TooManyRequestsError && error.retryAfterSeconds && !res.hasHeader("Retry-After")) res.setHeader("Retry-After", String(error.retryAfterSeconds));
  const requestId = getRequestId(req);
  const logEntry: Record<string, unknown> = {
    request_id: requestId,
    method: req.method,
    path: safeRequestPath(req.path),
    status: appError.statusCode,
    error_code: appError.code,
  };

  if (env.NODE_ENV === "development" && error instanceof Error) {
    logEntry.stack = error.stack;
  }

  if (appError.statusCode >= 500) {
    console.error(JSON.stringify(logEntry));
  }

  const response: ErrorResponse = {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details }),
    },
    request_id: requestId,
  };

  res.status(appError.statusCode).json(response);
}
