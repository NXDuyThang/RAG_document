import { GeminiOcrProvider } from "../../src/infrastructure/gemini/GeminiOcrProvider";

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
