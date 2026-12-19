import { createCanvas } from "@napi-rs/canvas";
import express from "express";
import JSZip from "jszip";
import request from "supertest";
import { errorHandler } from "../../src/common/middleware/errorHandler";
import { UnauthenticatedError } from "../../src/common/errors/httpErrors";
import type { AuthService } from "../../src/domain/auth/AuthService";
import { AttachmentQuestionService } from "../../src/domain/rag/AttachmentQuestionService";
import type { RagService } from "../../src/domain/rag/RagService";
import type { LlmRequest } from "../../src/infrastructure/ollama/LlmProvider";
import { createRagRouter } from "../../src/interfaces/http/ragRoutes";

const endpoint = "/api/v1/rag/attachments/query";
const limits = { maxFiles: 2, maxBytes: 2048, maxPdfPages: 4, concurrency: 1,
  maxContextChars: 1400, maxAnswerChars: 400, maxOutputTokens: 200, timeoutMs: 5000 };
function fixture() {
  let allowed = true;
  const auth = { authenticate: jest.fn(async (token: string) => {
    if (token !== "valid" || !allowed) throw new UnauthenticatedError();
    return { id: "synthetic-user" };
  }) } as unknown as AuthService;
  const complete = jest.fn(async (_request: LlmRequest) => JSON.stringify({ answer: "Kết quả thử", source_ids: [1] }));
  const app = express();
  app.use(express.json());
  app.use("/api/v1", createRagRouter(auth, { query: async () => ({ answer: "Normal route" }) } as unknown as RagService,
    100, new AttachmentQuestionService({ complete }, limits)));
  app.use(errorHandler);
  const query = () => request(app).post(endpoint).set("Authorization", "Bearer valid").field("question", "Có bao nhiêu ngày phép?");
  const text = () => query().attach("files", Buffer.from("Nhân viên có 12 ngày phép."), { filename: "chinh-sach.txt", contentType: "text/plain" });
  return { app, complete, query, text, revoke: () => { allowed = false; } };
}

test("answers using a text file or an image and returns file names as sources", async () => {
  const f = fixture();
  const answer = await f.text();
  expect(answer.status).toBe(200);
  expect(answer.headers["cache-control"]).toBe("no-store");
  expect(answer.body.data).toEqual({ answer: "Kết quả thử", sources: ["chinh-sach.txt"], limited: false });
  expect(JSON.parse(f.complete.mock.calls[0]![0].userPrompt).attachments[0].text).toContain("12 ngày");
  const canvas = createCanvas(12, 12);
  canvas.getContext("2d").fillRect(1, 1, 5, 5);
  const png = canvas.toBuffer("image/png");
  expect((await f.query().attach("files", png, { filename: "so-do.png", contentType: "image/png" })).status).toBe(200);
  expect(f.complete.mock.calls[1]![0].images).toEqual([{ mimeType: "image/png", base64: png.toString("base64") }]);
});

test("extracts DOCX text with a decompression limit", async () => {
  const f = fixture();
  const docx = (body: string) => new JSZip().file("[Content_Types].xml", "<Types/>")
    .file("word/document.xml", `<w:document><w:p><w:r><w:t>${body}</w:t></w:r></w:p></w:document>`)
    .generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  expect((await f.query().attach("files", await docx("12 ngày &amp; điều kiện"), { filename: "chinh-sach.docx", contentType: mime })).status).toBe(200);
  expect(f.complete.mock.calls[0]![0].userPrompt).toContain("12 ngày & điều kiện");
  expect((await f.query().attach("files", await docx("x".repeat(10000)), { filename: "lon.docx", contentType: mime })).status).toBe(413);
});

test("withholds code from an attachment answer even when the model supplies a real source", async () => {
  const f = fixture();
  f.complete.mockResolvedValueOnce(JSON.stringify({ answer: "print('generated code')", source_ids: [1] }));
  const result = await f.text();
  expect(result.status).toBe(503);
  expect(JSON.stringify(result.body)).not.toContain("generated code");
  expect(f.complete.mock.calls[0]![0].systemPrompt).toContain("Không tạo, viết lại");
});

test("accepts long questions for an attachment up to the multipart field size limit", async () => {
  const f = fixture();
  const query = (question: string) => request(f.app).post(endpoint).set("Authorization", "Bearer valid")
    .field("question", question).attach("files", Buffer.from("Nội dung mẫu"), "sample.txt");
  const question = "Giải thích chi tiết cho đồng nghiệp mới. ".repeat(100).trim();
  expect(question.length).toBeGreaterThan(3000);
  expect((await query(question)).status).toBe(200);
  expect(JSON.parse(f.complete.mock.calls[0]![0].userPrompt).question).toBe(question);
  expect((await query("x".repeat(16_385))).status).toBe(413);
  expect(f.complete).toHaveBeenCalledTimes(1);
});

test("requires authentication and rejects absent, oversized, unsupported and malformed inputs", async () => {
  const f = fixture();
  expect((await request(f.app).post(endpoint).field("question", "Hỏi")).status).toBe(401);
  expect((await request(f.app).post(endpoint + "/missing").set("Authorization", "Bearer valid")).status).toBe(404);
  expect((await f.query()).status).toBe(400);
  expect((await f.query().attach("files", Buffer.alloc(2049), "too-big.txt")).status).toBe(413);
  expect((await f.query().attach("files", Buffer.from("test"), "gone.pptx")).status).toBe(415);
  expect((await f.query().attach("files", Buffer.from("not an image"), "fake.png")).status).toBe(415);
  expect((await f.query().field("source_id", "unexpected").attach("files", Buffer.from("test"), "test.txt")).status).toBe(400);
  expect(f.complete).not.toHaveBeenCalled();
});

test("handles missing evidence and rechecks the session before sending the answer", async () => {
  const f = fixture();
  expect((await f.query().attach("files", Buffer.from("   "), "blank.txt")).body.data.sources).toEqual([]);
  expect(f.complete).not.toHaveBeenCalled();
  f.complete.mockResolvedValueOnce(JSON.stringify({ answer: "Unsupported claim", source_ids: [] }));
  expect((await f.text()).body.data.answer).toMatch(/chưa tìm thấy đủ căn cứ/u);
  f.complete.mockImplementationOnce(async () => { f.revoke(); return JSON.stringify({ answer: "Không được xuất bản", source_ids: [1] }); });
  const revoked = await f.text();
  expect(revoked.status).toBe(401);
  expect(JSON.stringify(revoked.body)).not.toContain("Không được xuất bản");
});

test("rejects overlapping requests and allows resending after completion", async () => {
  const f = fixture();
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const hold = new Promise<void>(resolve => { release = resolve; });
  f.complete.mockImplementationOnce(async () => {
    entered();
    await hold;
    return JSON.stringify({ answer: "Kết quả thử", source_ids: [1] });
  });
  const first = f.text().then(result => result);
  await started;
  try { expect((await f.text()).status).toBe(429); } finally { release(); }
  expect((await first).status).toBe(200);
  expect((await f.text()).status).toBe(200);
});
