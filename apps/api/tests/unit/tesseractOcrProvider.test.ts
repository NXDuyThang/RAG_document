jest.mock("child_process", () => ({ execFile: Object.assign(jest.fn(), { [require("util").promisify.custom]: jest.fn() }) }));
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";
import { TesseractOcrProvider, type TesseractOcrConfig } from "../../src/infrastructure/tesseract/TesseractOcrProvider";
import { createOcrProvider } from "../../src/infrastructure/createOcrProvider";
import { env } from "../../src/config/env";

const execute = (execFile as unknown as Record<symbol, jest.Mock>)[promisify.custom]!;
const config: TesseractOcrConfig = { executable: "C:/OCR engine/tesseract.exe", languages: "vie+eng", dataPath: "C:/OCR data", pageSegmentation: "3", threads: 2, concurrency: 1, timeoutMs: 1000, maxImageBytes: 100, maxOutputBytes: 1024 };
const image = { content: Buffer.from("image"), mimeType: "image/png", source: "PRIVATE-DOCUMENT-PATH" };
beforeEach(() => execute.mockReset().mockResolvedValue({ stdout: "Dòng 1\r\nDòng 2\f", stderr: "" }));
afterEach(() => jest.restoreAllMocks());

it("runs a bounded local CLI without a shell/source label and cleans its private input", async () => {
  const fetch = jest.spyOn(global, "fetch");
  await expect(new TesseractOcrProvider(config).recognize(image)).resolves.toBe("Dòng 1\nDòng 2");
  const [executable, args, options] = execute.mock.calls[0]!;
  expect(executable).toBe(config.executable);
  expect(args).toEqual([expect.stringContaining("input.png"), "stdout", "-l", "vie+eng", "--oem", "1", "--psm", "3", "--tessdata-dir", config.dataPath]);
  expect(options).toMatchObject({ shell: false, windowsHide: true, timeout: 1000, maxBuffer: 1024, env: expect.objectContaining({ OMP_THREAD_LIMIT: "2" }) });
  expect(JSON.stringify(args)).not.toContain(image.source);
  await expect(fs.stat(path.dirname(args[0]))).rejects.toMatchObject({ code: "ENOENT" });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  { ...image, content: Buffer.alloc(0) }, { ...image, content: Buffer.alloc(101) },
  { ...image, mimeType: "image/svg+xml" },
])("rejects invalid image input before spawning", async (invalid) => {
  await expect(new TesseractOcrProvider(config).recognize(invalid)).rejects.toMatchObject({ code: "OCR_IMAGE_FAILED" });
  expect(execute).not.toHaveBeenCalled();
});

it.each([
  [{ code: "ENOENT", message: "private executable" }, "OCR_CONFIGURATION", true],
  [{ code: 1, stderr: "Error opening data file PRIVATE-DOCUMENT-PATH" }, "OCR_CONFIGURATION", true],
  [{ killed: true }, "OCR_TIMEOUT", true],
  [{ code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" }, "OCR_IMAGE_FAILED", false],
  [{ code: 1, stderr: "invalid private image" }, "OCR_IMAGE_FAILED", false],
])("sanitizes native failures, does not retry/cloud-fallback, and cleans inputs %#", async (error, code, stop) => {
  execute.mockRejectedValue(error);
  const failure = await new TesseractOcrProvider(config).recognize(image).catch((value: unknown) => value);
  expect(failure).toMatchObject({ code, stopDocumentOcr: stop });
  expect(String(failure)).not.toMatch(/PRIVATE|private/u);
  expect(execute).toHaveBeenCalledTimes(1);
  await expect(fs.stat(path.dirname(execute.mock.calls[0]![1][0]))).rejects.toMatchObject({ code: "ENOENT" });
});

it("treats blank pages as empty text and isolates concurrent requests", async () => {
  let active = 0; let peak = 0;
  execute.mockImplementation(async () => { active += 1; peak = Math.max(peak, active); await new Promise((resolve) => setTimeout(resolve, 5)); active -= 1; return { stdout: "\n\f", stderr: "" }; });
  const provider = new TesseractOcrProvider(config);
  await expect(Promise.all([provider.recognize(image), provider.recognize(image)])).resolves.toEqual(["", ""]);
  expect(peak).toBe(1);
  expect(execute.mock.calls[0]![1][0]).not.toBe(execute.mock.calls[1]![1][0]);
});

it("selects Tesseract explicitly without requiring/calling Gemini or Ollama", async () => {
  const fetch = jest.spyOn(global, "fetch");
  const provider = createOcrProvider({ ...env, OCR_ENABLED: true, OCR_PROVIDER: "tesseract", TESSERACT_EXECUTABLE: config.executable, TESSERACT_LANGUAGES: "vie+eng", GEMINI_API_KEY: "", OLLAMA_OCR_MODEL: "" });
  expect(provider).toBeInstanceOf(TesseractOcrProvider);
  await expect(provider!.recognize(image)).resolves.toBe("Dòng 1\nDòng 2");
  expect(fetch).not.toHaveBeenCalled();
  expect(createOcrProvider({ ...env, OCR_ENABLED: false, OCR_PROVIDER: "tesseract" })).toBeUndefined();
});
