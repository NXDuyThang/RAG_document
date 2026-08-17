import request from "supertest";
import app from "../../src/app";

describe("F00 HTTP foundation", () => {
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it("returns the public health response with the exact contract schema", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(Object.keys(response.body).sort()).toEqual(["status", "timestamp"]);
    expect(response.body.status).toBe("ok");
    expect(new Date(response.body.timestamp).toISOString()).toBe(
      response.body.timestamp,
    );
    expect(response.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("returns a standard 404 without stack and uses one request ID in response and log", async () => {
    const response = await request(app).get(
      "/api/v1/unknown?token=must-not-be-logged",
    );
    const requestId = String(response.headers["x-request-id"]);
    const logEntries = logSpy.mock.calls.map(
      ([message]) => JSON.parse(String(message)) as Record<string, unknown>,
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route GET /api/v1/unknown not found",
      },
      request_id: requestId,
    });
    expect(JSON.stringify(response.body)).not.toContain("stack");
    expect(logEntries).toContainEqual(
      expect.objectContaining({
        request_id: requestId,
        method: "GET",
        path: "/api/v1/unknown",
        status: 404,
      }),
    );
    expect(JSON.stringify(logEntries)).not.toContain("must-not-be-logged");
  });

  it("maps malformed JSON to a safe validation error", async () => {
    const response = await request(app)
      .post("/api/v1/unknown")
      .set("Content-Type", "application/json")
      .send("{invalid");

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: "VALIDATION_ERROR",
      message: "Request body contains invalid JSON",
    });
    expect(response.body.request_id).toBe(response.headers["x-request-id"]);
    expect(JSON.stringify(response.body)).not.toContain("stack");
  });

  it("sets CORS only for the configured web origin", async () => {
    const allowed = await request(app)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:3000");
    const denied = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://untrusted.example");

    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000",
    );
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
