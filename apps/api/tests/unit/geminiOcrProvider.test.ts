import { GeminiOcrProvider } from "../../src/infrastructure/gemini/GeminiOcrProvider";
import { createOcrProvider } from "../../src/infrastructure/createOcrProvider";
import { env } from "../../src/config/env";

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
afterEach(() => jest.restoreAllMocks());

it("sends an image through Gemini inline data and normalizes transcription", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { candidates: [{ content: { parts: [{ text: "Dòng 1\r\nDòng 2" }] } }] }));
  const provider = new GeminiOcrProvider("https://example.test/v1beta/", "secret-key", "gemini-2.5-flash", 1000, 100);
  await expect(provider.recognize({ content: Buffer.from("image"), mimeType: "image/png", source: "page:1" })).resolves.toBe("Dòng 1\nDòng 2");
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(String(url)).not.toContain("secret-key");
  expect(init?.headers).toEqual(expect.objectContaining({ "x-goog-api-key": "secret-key" }));
  const body = JSON.parse(String(init?.body));
  expect(body.contents[0].parts[1].inlineData).toEqual({ mimeType: "image/png", data: Buffer.from("image").toString("base64") });
});

it("rejects invalid images before network access and invalid model output", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, {}));
  const provider = new GeminiOcrProvider("https://example.test/v1beta/", "key", "model", 1000, 3);
  await expect(provider.recognize({ content: Buffer.from("large"), mimeType: "image/png", source: "page:1" })).rejects.toThrow("invalid");
  await expect(provider.recognize({ content: Buffer.from("ok"), mimeType: "image/svg+xml", source: "page:1" })).rejects.toThrow("invalid");
  expect(fetchMock).not.toHaveBeenCalled();
  await expect(provider.recognize({ content: Buffer.from("ok"), mimeType: "image/png", source: "page:1" })).rejects.toThrow("invalid OCR response");
});

it("routes Gemini OCR to the configured model and only returns its transcription", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, {
    candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, text: "Internal analysis" }, { text: "Bản quét" }] } }],
  }));
  const provider = createOcrProvider({
    ...env, OCR_ENABLED: true, OCR_PROVIDER: "gemini", GEMINI_API_BASE_URL: "https://example.test/v1beta",
    GEMINI_OCR_MODEL: "test-vision", GEMINI_API_KEY: "test-key", OCR_MAX_IMAGE_BYTES: 100,
  });
  await expect(provider!.recognize({ content: Buffer.from("image"), mimeType: "image/jpg", source: "private-file-path" })).resolves.toBe("Bản quét");
  const [url, request] = fetchMock.mock.calls[0]!;
  expect(String(url)).toBe("https://example.test/v1beta/models/test-vision:generateContent");
  expect(JSON.parse(String(request?.body)).contents[0].parts[1].inlineData.mimeType).toBe("image/jpeg");
  expect(request?.body).not.toContain("private-file-path");
});

it("rejects incomplete OCR without retrying or switching providers", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, {
    candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "Partial page" }] } }],
  }));
  const provider = new GeminiOcrProvider("https://example.test/", "key", "model", 1000, 100);
  await expect(provider.recognize({ content: Buffer.from("image"), mimeType: "image/png", source: "page:1" })).rejects.toThrow("did not complete");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("accepts a completed blank image without generating text or retrying", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(200, { candidates: [{ finishReason: "STOP", content: { role: "model" } }] }));
  const provider = new GeminiOcrProvider("https://example.test/", "key", "model", 1000, 100);
  await expect(provider.recognize({ content: Buffer.from("image"), mimeType: "image/png", source: "page:1" })).resolves.toBe("");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("returns a safe quota error immediately instead of retrying", async () => {
  const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(response(429, { error: { message: "private provider details" } }));
  const provider = new GeminiOcrProvider("https://example.test/", "key", "model", 1000, 100);
  await expect(provider.recognize({ content: Buffer.from("image"), mimeType: "image/png", source: "page:1" }))
    .rejects.toMatchObject({ code: "OCR_RATE_LIMITED", stopDocumentOcr: true, message: "Gemini OCR rate limit reached" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("shares the configured OCR concurrency limit across images and releases after rejection", async () => {
  let finishFirst!: (value: Response) => void;
  const fetchMock = jest.spyOn(global, "fetch")
    .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockResolvedValueOnce(response(200, { candidates: [{ content: { parts: [{ text: "Page 2" }] } }] }));
  const provider = new GeminiOcrProvider("https://example.test/", "key", "model", 1000, 100, 1, 1);
  const image = { content: Buffer.from("image"), mimeType: "image/png", source: "page" };
  const first = expect(provider.recognize(image)).rejects.toThrow("rejected OCR request");
  const second = provider.recognize(image);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  finishFirst(response(403, {}));
  await first;
  await expect(second).resolves.toBe("Page 2");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
