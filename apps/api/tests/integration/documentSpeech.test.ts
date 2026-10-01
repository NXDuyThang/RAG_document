import express from "express";
import request from "supertest";
import { errorHandler } from "../../src/common/middleware/errorHandler";
import { ForbiddenError, UnauthenticatedError } from "../../src/common/errors/httpErrors";
import { NotFoundError } from "../../src/common/errors/AppError";
import type { AuthService } from "../../src/domain/auth/AuthService";
import type { DocumentSpeechService } from "../../src/domain/documents/DocumentSpeechService";
import { createSpeechRouter } from "../../src/interfaces/http/speechRoutes";

describe("document speech API", () => {
  const documentId = "64b000000000000000000001";
  const result = { audioBase64: "WA==", contentType: "audio/mpeg", alignment: { characters: ["X"], character_start_times_seconds: [0], character_end_times_seconds: [0.1] }, model: "eleven_v4", voiceId: "voice-fixed" };
  function fixture() {
    const auth = { authenticate: jest.fn(async (token: string) => {
      if (token === "valid") return { id: "user", role: "USER" };
      throw new UnauthenticatedError();
    }) } as unknown as AuthService;
    const speech = { synthesize: jest.fn(async () => result), listVoices: jest.fn(() => [{ id: "voice-fixed", name: "Giọng mặc định" }, { id: "voice-new", name: "Giọng mới" }]) } as unknown as DocumentSpeechService;
    const app = express();
    app.use(express.json());
    app.use("/api/v1", createSpeechRouter(auth, speech, 20));
    app.use(errorHandler);
    return { app, speech };
  }

  it("returns audio and alignment for an authenticated valid source segment", async () => {
    const { app, speech } = fixture();
    const response = await request(app).post(`/api/v1/documents/${documentId}/speech`).set("Authorization", "Bearer valid").send({ text: "Nội dung tài liệu" });
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(expect.objectContaining({ audio_base64: "WA==", model: "eleven_v4", voice_id: "voice-fixed" }));
    expect(speech.synthesize).toHaveBeenCalledWith(documentId, "Nội dung tài liệu", expect.objectContaining({ id: "user" }), undefined);
  });

  it("lists configured voices and forwards an allowed voice selection", async () => {
    const { app, speech } = fixture();
    const voices = await request(app).get("/api/v1/speech/voices").set("Authorization", "Bearer valid");
    expect(voices.status).toBe(200);
    expect(voices.body.data).toHaveLength(2);
    await request(app).post(`/api/v1/documents/${documentId}/speech`).set("Authorization", "Bearer valid").send({ text: "Nội dung tài liệu", voice_id: "voice-new" });
    expect(speech.synthesize).toHaveBeenLastCalledWith(documentId, "Nội dung tài liệu", expect.objectContaining({ id: "user" }), "voice-new");
  });

  it("rejects invalid input and unauthenticated requests before synthesis", async () => {
    const { app, speech } = fixture();
    expect((await request(app).post(`/api/v1/documents/${documentId}/speech`).set("Authorization", "Bearer valid").send({ text: "" })).status).toBe(400);
    expect((await request(app).post(`/api/v1/documents/${documentId}/speech`).send({ text: "Nội dung" })).status).toBe(401);
    expect(speech.synthesize).not.toHaveBeenCalled();
  });

  it.each([
    [new ForbiddenError(), 403],
    [new NotFoundError("Không tìm thấy tài liệu"), 404],
  ])("does not expose inaccessible or missing documents", async (error, status) => {
    const { app, speech } = fixture();
    (speech.synthesize as jest.Mock).mockRejectedValueOnce(error);
    const response = await request(app).post(`/api/v1/documents/${documentId}/speech`).set("Authorization", "Bearer valid").send({ text: "Nội dung" });
    expect(response.status).toBe(status);
  });
});
