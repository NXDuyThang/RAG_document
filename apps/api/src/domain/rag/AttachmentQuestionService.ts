import { ANSWER_POLICY, containsCode, hasUnknownCitation } from "./answerPolicy";
import JSZip from "jszip";
import { Readable } from "node:stream";
import { AppError, ValidationError } from "../../common/errors/AppError";
import { DependencyUnavailableError, PayloadTooLargeError, UnsupportedMediaTypeError } from "../../common/errors/httpErrors";
import type { LlmImage, LlmProvider } from "../../infrastructure/ollama/LlmProvider";
import { decodePlainText } from "../processing/PlainTextExtractor";

type AttachmentFile = Pick<Express.Multer.File, "originalname" | "mimetype" | "buffer">;
type Source = { name: string; text?: string; image?: LlmImage; limited?: boolean };
export interface AttachmentLimits { maxFiles: number; maxBytes: number; maxPdfPages: number; concurrency: number }
type Options = AttachmentLimits & { maxContextChars: number; maxAnswerChars: number; maxOutputTokens: number; timeoutMs: number };

const fileTypes = new Map([
  [".pdf", ["application/pdf"]],
  [".docx", ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]],
  [".txt", ["text/plain"]],
  [".md", ["text/plain", "text/markdown", "text/x-markdown"]],
  [".png", ["image/png"]],
  [".jpg", ["image/jpeg"]],
  [".jpeg", ["image/jpeg"]],
]);

async function readDocx(buffer: Buffer, maxXmlBytes: number, signal: AbortSignal) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = zip.file("word/document.xml");
  if (!xml || !zip.file("[Content_Types].xml") || Object.keys(zip.files).some(path => /(?:vbaProject\.bin|EncryptedPackage)$/iu.test(path))) {
    throw new UnsupportedMediaTypeError("DOCX không hợp lệ hoặc có macro.");
  }
  const parts: Buffer[] = [];
  let size = 0;
  const input = xml.nodeStream("nodebuffer") as Readable;
  const stream = new Readable().wrap(input);
  try {
    for await (const part of stream) {
      signal.throwIfAborted();
      const bytes = Buffer.from(part);
      size += bytes.length;
      if (size > maxXmlBytes) throw new PayloadTooLargeError("Nội dung giải nén của DOCX vượt giới hạn.");
      parts.push(bytes);
    }
  } finally { input.destroy(); }
  const xmlText = Buffer.concat(parts).toString("utf8");
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return [...xmlText.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/gu)].map(([, paragraph]) =>
    [...paragraph!.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b[^>]*\/>/gu)].map(([, text, separator]) =>
      separator ? " " : text!.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[a-f\d]+);/giu, (original, key: string) => {
        if (key[0] !== "#") return entities[key] ?? original;
        const value = key[1]?.toLowerCase() === "x" ? Number.parseInt(key.slice(2), 16) : Number(key.slice(1));
        return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : original;
      }),
    ).join(""),
  ).filter(Boolean).join("\n");
}

async function readPdf(buffer: Buffer, maxPages: number, maxChars: number, signal: AbortSignal) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: true });
  const stop = () => { void task.destroy().catch(() => undefined); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    signal.throwIfAborted();
    const pdf = await task.promise;
    if (pdf.numPages > maxPages) throw new PayloadTooLargeError(`PDF vượt giới hạn ${maxPages} trang.`);
    const pages: string[] = [];
    let remaining = maxChars;
    let limited = false;
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted();
      if (remaining <= 0) { limited = true; break; }
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = content.items.map(item => "str" in item ? item.str : "").join(" ").trim();
      page.cleanup();
      if (!text) { limited = true; continue; }
      const block = `Trang ${i}:\n${text}`;
      pages.push(block.slice(0, remaining));
      if (block.length > remaining) limited = true;
      remaining -= block.length;
    }
    return { text: pages.join("\n\n"), limited };
  } finally {
    signal.removeEventListener("abort", stop);
    await task.destroy().catch(() => undefined);
  }
}

function imageSize(buffer: Buffer, png: boolean): [number, number] {
  if (png) {
    if (buffer.length >= 33 && buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
        buffer.readUInt32BE(8) === 13 && buffer.toString("ascii", 12, 16) === "IHDR") {
      return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
    }
  } else if (buffer.subarray(0, 2).toString("hex") === "ffd8") {
    let offset = 2;
    while (offset + 3 < buffer.length && buffer[offset] === 0xff) {
      const marker = buffer[offset + 1]!;
      if (marker === 0xff) { offset++; continue; }
      const size = buffer.readUInt16BE(offset + 2);
      if (size < 2 || offset + 2 + size > buffer.length || marker === 0xda || marker === 0xd9) break;
      if ([0xc0, 0xc1, 0xc2].includes(marker) && size >= 8) {
        return [buffer.readUInt16BE(offset + 7), buffer.readUInt16BE(offset + 5)];
      }
      offset += 2 + size;
    }
  }
  throw new UnsupportedMediaTypeError("Ảnh không đúng định dạng PNG hoặc JPEG.");
}

export class AttachmentQuestionService {
  constructor(private readonly llm: LlmProvider, readonly options: Options) {}

  private async read(file: AttachmentFile, signal: AbortSignal): Promise<Source> {
    const name = file.originalname.replace(/^.*[\\/]/u, "").replace(/[\p{Cc}\p{Cf}]/gu, "").slice(-180);
    const extension = /\.[a-z0-9]+$/iu.exec(name)?.[0].toLowerCase() ?? "";
    const mimeTypes = fileTypes.get(extension);
    if (!mimeTypes || (!mimeTypes.includes(file.mimetype) && file.mimetype !== "application/octet-stream")) {
      throw new UnsupportedMediaTypeError("Chỉ hỗ trợ PDF, DOCX, TXT, MD, PNG và JPEG.");
    }
    try {
      const { buffer } = file;
      if (!buffer.length) throw new ValidationError("Tệp đính kèm rỗng.");
      if (extension === ".png" || extension === ".jpg" || extension === ".jpeg") {
        const [width, height] = imageSize(buffer, extension === ".png");
        if (!width || !height || width * height > 16_000_000) throw new PayloadTooLargeError("Ảnh vượt giới hạn 16 megapixel.");
        return { name, image: { mimeType: extension === ".png" ? "image/png" : "image/jpeg", base64: buffer.toString("base64") } };
      }
      if (extension === ".pdf") {
        if (buffer.toString("ascii", 0, 5) !== "%PDF-") throw new UnsupportedMediaTypeError("Tệp không đúng định dạng PDF.");
        return { name, ...await readPdf(buffer, this.options.maxPdfPages, this.options.maxContextChars * 16, signal) };
      }
      const text = extension === ".docx" ? await readDocx(buffer, this.options.maxBytes * 4, signal) : decodePlainText(buffer);
      return { name, text };
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof AppError) throw error;
      throw new ValidationError("Không thể đọc tệp đính kèm. Tệp có thể bị lỗi hoặc được bảo vệ.");
    }
  }

  async answer(question: string, files: readonly AttachmentFile[], signal: AbortSignal, verifySession: () => Promise<unknown>) {
    const sources: Source[] = [];
    for (const file of files) sources.push(await this.read(file, signal));
    if (!sources.some(source => source.image || source.text?.trim())) {
      await verifySession();
      return { answer: "Không tìm thấy văn bản có thể đọc trong tệp. Nếu đây là tài liệu scan, hãy đính kèm ảnh của trang cần hỏi.", sources: [], limited: true };
    }
    const parts = sources.map((source, index) => {
      const budget = Math.max(1, Math.floor(this.options.maxContextChars / sources.length));
      const text = source.text?.trim() ?? "";
      const blocks = text.match(/[\s\S]{1,900}(?:\s|$)|[\s\S]{1,900}/gu) ?? [];
      const terms = new Set(question.toLocaleLowerCase("vi").match(/[\p{L}\p{N}]{3,}/gu) ?? []);
      const ranked = blocks.map((block, order) => ({
        block, order, hits: [...new Set(block.toLocaleLowerCase("vi").match(/[\p{L}\p{N}]{3,}/gu) ?? [])].filter(term => terms.has(term)).length,
      })).sort((a, b) => b.hits - a.hits || a.order - b.order);
      const extracted = text.length <= budget ? text : ranked.slice(0, Math.ceil(budget / 900))
        .sort((a, b) => a.order - b.order).map(entry => entry.block).join("\n").slice(0, budget);
      return { id: index + 1, name: source.name, text: extracted, limited: Boolean(source.limited || extracted.length < text.length || (!source.image && !text)),
        ...(source.image ? { image_number: sources.slice(0, index + 1).filter(item => item.image).length } : {}) };
    });
    await verifySession();
    signal.throwIfAborted();
    let result: unknown;
    try {
      const raw = await this.llm.complete({
        systemPrompt: `${ANSWER_POLICY}\nTrong luồng này CONTEXT gồm trường attachments do backend dựng và các ảnh đính kèm. Ảnh thứ n ứng với image_number n. Trả JSON có answer và source_ids (mảng ID nguồn thực sự dùng). Nếu thiếu căn cứ, trả source_ids rỗng. Chỉ dùng source_ids để trích nguồn.`,
        userPrompt: JSON.stringify({ question, attachments: parts }),
        images: sources.flatMap(source => source.image ? [source.image] : []),
        timeoutMs: this.options.timeoutMs, maxOutputTokens: this.options.maxOutputTokens, signal,
        responseSchema: { type: "object", required: ["answer", "source_ids"], additionalProperties: false,
          properties: { answer: { type: "string" }, source_ids: { type: "array", items: { type: "integer" } } } },
      });
      result = JSON.parse(raw);
    } catch {
      signal.throwIfAborted();
      throw new DependencyUnavailableError("Dịch vụ AI chưa thể trả lời tệp đính kèm. Nếu đang hỏi về ảnh, hãy kiểm tra model có hỗ trợ ảnh.");
    }
    await verifySession();
    const output = result as { answer?: unknown; source_ids?: unknown } | null;
    if (typeof output?.answer !== "string" || !output.answer.trim() || containsCode(output.answer) || hasUnknownCitation(output.answer, []) || !Array.isArray(output.source_ids)) {
      throw new DependencyUnavailableError("Mô hình trả kết quả đính kèm không hợp lệ.");
    }
    const ids = [...new Set(output.source_ids)];
    if (ids.some(id => !Number.isInteger(id) || id < 1 || id > sources.length || (!parts[id - 1]?.text && !parts[id - 1]?.image_number))) {
      throw new DependencyUnavailableError("Mô hình trả nguồn đính kèm không hợp lệ.");
    }
    if (!ids.length) return { answer: "Mình chưa tìm thấy đủ căn cứ trong tệp đính kèm để trả lời câu hỏi này.", sources: [], limited: parts.some(part => part.limited) };
    return { answer: output.answer.trim().slice(0, this.options.maxAnswerChars),
      sources: ids.map(id => sources[id - 1]!.name), limited: parts.some(part => part.limited) };
  }
}
