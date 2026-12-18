import request from "supertest";
import { createApp } from "../../src/app";
import { env } from "../../src/config/env";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

function fixture(limit = 20) {
  const users = new InMemoryUsers([]);
  const app = createApp({
    users,
    departments: new InMemoryDepartments([]),
    audits: new InMemoryAudits(),
    masterData: new InMemoryMasterData(),
  }, false, limit);
  return { api: request(app), users };
}

describe("API request protection", () => {
  beforeEach(() => jest.spyOn(console, "log").mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it("only exposes API responses to the configured web origin and sets security headers", async () => {
    const { api } = fixture();
    const origin = new URL(env.WEB_ORIGIN).origin;
    await api.get("/api/v1/health").set("Origin", origin)
      .expect("Access-Control-Allow-Origin", origin)
      .expect("X-Content-Type-Options", "nosniff")
      .expect("X-Frame-Options", "DENY")
      .expect(200);
    const response = await api.get("/api/v1/health").set("Origin", "https://unapproved.vercel.app").expect(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("limits bursts across API routes and returns retry guidance", async () => {
    const { api } = fixture(2);
    await api.get("/api/v1/health").expect(200);
    await api.get("/api/v1/auth/me").expect(401);
    const limited = await api.get("/api/v1/health").expect(429);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect(limited.body.error.code).toBe("TOO_MANY_REQUESTS");
  });

  it("rejects oversized JSON and nested login values before any credential lookup", async () => {
    const { api, users } = fixture();
    const lookup = jest.spyOn(users, "findByLogin");
    const large = await api.post("/api/v1/auth/login").send({ username: "u".repeat(1_048_576), password: "test" }).expect(413);
    expect(large.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    await api.post("/api/v1/auth/login").send({ username: { value: "user" }, password: "test" }).expect(400);
    expect(lookup).not.toHaveBeenCalled();
    await api.get("/api/v1/unknown").expect(404);
  });
});
