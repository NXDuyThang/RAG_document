import { Router } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { DependencyUnavailableError, PayloadTooLargeError, TooManyRequestsError } from "../../common/errors/httpErrors";
import { AuthService } from "../../domain/auth/AuthService";
import { RagService } from "../../domain/rag/RagService";
import type { RagInput } from "../../domain/rag/types";
import { authenticate } from "./authMiddleware";
import { schemas, validate } from "./validation";
import { normalizeError, ValidationError } from "../../common/errors/AppError";
import { getRequestId } from "../../common/middleware/requestLogger";
import type { AttachmentQuestionService } from "../../domain/rag/AttachmentQuestionService";

export function createRagRouter(auth: AuthService, service: RagService, limitPerMinute: number, attachments?: AttachmentQuestionService): Router {
  const router = Router();
  const logged = authenticate(auth);
  const limiter = rateLimit({ windowMs: 60_000, limit: limitPerMinute, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Too many RAG requests")) });
  if (attachments) {
    const maxFiles = attachments.options.maxFiles;
    const receive = multer({ storage: multer.memoryStorage(), limits: {
      fileSize: attachments.options.maxBytes, files: maxFiles, fields: 1, fieldSize: 16_384, parts: maxFiles + 2,
    } }).array("files", maxFiles);
    const fields = z.strictObject({ question: schemas.ragQuery.shape.question });
    let active = 0;
    router.post("/rag/attachments/query", logged, limiter, validate("query", schemas.emptyQuery), (req, res, next) => {
      if (!req.is("multipart/form-data")) return next(new ValidationError("Yêu cầu đính kèm cần dùng multipart/form-data."));
      if (active >= attachments.options.concurrency) return next(new TooManyRequestsError("Đang có yêu cầu đính kèm khác.", 5));
      active++;
      const request = new AbortController();
      const disconnect = () => request.abort();
      res.once("close", disconnect);
      // Keep the slot until the upload/parser or model work actually ends.
      receive(req, res, (uploadError: unknown) => {
        const timeout = setTimeout(() => request.abort(), attachments.options.timeoutMs);
        const finish = async () => {
          try {
            if (uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FIELD_VALUE") {
              throw new PayloadTooLargeError("Nội dung câu hỏi đính kèm vượt kích thước yêu cầu.");
            }
            if (uploadError instanceof multer.MulterError && ["LIMIT_FILE_SIZE", "LIMIT_FILE_COUNT", "LIMIT_PART_COUNT"].includes(uploadError.code)) {
              throw new PayloadTooLargeError("Tệp hoặc số lượng tệp đính kèm vượt giới hạn.");
            }
            if (uploadError) throw new ValidationError("Không thể đọc dữ liệu đính kèm.");
            const payload = fields.safeParse(req.body);
            const files = Array.isArray(req.files) ? req.files : [];
            if (!payload.success || !files.length) throw new ValidationError("Hãy nhập câu hỏi và chọn ít nhất một tệp.");
            const token = req.get("authorization")!.slice(7);
            const data = await attachments.answer(payload.data.question, files, request.signal, () => auth.authenticate(token));
            if (!res.destroyed) {
              request.signal.throwIfAborted();
              res.set("Cache-Control", "no-store").json({ data });
            }
          } catch (error) {
            if (!res.destroyed) next(request.signal.aborted ? new DependencyUnavailableError("Đã hết thời gian hỏi đáp tệp đính kèm.") : error);
          } finally {
            clearTimeout(timeout);
            res.removeListener("close", disconnect);
            active--;
          }
        };
        void finish();
      });
    });
  }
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
