import { Router } from "express";
import rateLimit from "express-rate-limit";
import { TooManyRequestsError } from "../../common/errors/httpErrors";
import { AuthService } from "../../domain/auth/AuthService";
import { RagService } from "../../domain/rag/RagService";
import type { RagInput } from "../../domain/rag/types";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";
import { normalizeError } from "../../common/errors/AppError";
import { getRequestId } from "../../common/middleware/requestLogger";

export function createRagRouter(auth: AuthService, service: RagService, limitPerMinute: number): Router {
  const router = Router();
  const logged = authenticate(auth);
  const limiter = rateLimit({ windowMs: 60_000, limit: limitPerMinute, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Too many RAG requests")) });
  router.post("/rag/query", logged, limiter, validate("query", schemas.emptyQuery), validate("body", schemas.ragQuery), async (req, res, next) => {
    const streaming = req.get("accept") === "text/event-stream";
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const send = (event: string, data: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      if (!res.headersSent) {
        res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
        res.flushHeaders();
        heartbeat = setInterval(() => { if (!res.destroyed && !res.writableEnded) res.write(": heartbeat\n\n"); }, 15000);
        res.once("close", () => clearInterval(heartbeat));
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    try {
      const data = await service.query(req.validated as RagInput, req.currentUser!, streaming ? (stage) => send("progress", { stage }) : undefined, getRequestId(req));
      if (streaming) { send("result", { data }); res.end(); }
      else res.set("Cache-Control", "no-store").json({ data });
    } catch (error) {
      if (!res.headersSent) next(error);
      else {
        const failure = normalizeError(error);
        // No upstream error text, sources, intermediate answers or tool output.
        send("failure", { status: failure.statusCode, code: failure.code });
        res.end();
      }
    } finally { clearInterval(heartbeat); }
  });
  return router;
}
