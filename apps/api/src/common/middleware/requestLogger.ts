import { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

type RequestWithId = Request & { requestId?: string };

export function getRequestId(req: Request): string {
  return (req as RequestWithId).requestId ?? "unknown";
}

export function safeRequestPath(path: string): string {
  return path.replace(/^((?:\/api\/v1)?\/public\/documents\/)[^/]+/iu, "$1[REDACTED]");
}

export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const requestId = randomUUID();
  (req as RequestWithId).requestId = requestId;
  res.setHeader("X-Request-ID", requestId);

  const start = Date.now();
  res.on("finish", () => {
    console.log(
      JSON.stringify({
        request_id: requestId,
        method: req.method,
        path: safeRequestPath(req.path),
        status: res.statusCode,
        duration_ms: Date.now() - start,
      }),
    );
  });

  next();
}
