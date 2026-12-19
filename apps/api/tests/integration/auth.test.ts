import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";
import { SESSION_IDLE_TIMEOUT_MS } from "@document-rag/contracts";
import { createApp } from "../../src/app";
import { DependencyUnavailableError, UnauthenticatedError } from "../../src/common/errors/httpErrors";
import type { AdminAuthProvider, UserRecord } from "../../src/domain/auth/types";
import { InMemoryAuthSessions } from "../../src/domain/auth/authSessions";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const secret = "integration-test-secret-that-is-long-enough";
const departmentId = "64b000000000000000000001";
const adminId = "64a000000000000000000001";
const userId = "64a000000000000000000002";

async function fixture(loginLimit = 20, adminAuthProvider?: AdminAuthProvider, defaultUserDepartmentName = "Tài chính", ttl = { jwtTtl: "15m", jwtTtlSeconds: 900 }, authSessions?: InMemoryAuthSessions) {
  const now = new Date("2026-08-17T00:00:00.000Z");
  const records: UserRecord[] = [
    { id: adminId, username: "admin", password_hash: await bcrypt.hash("AdminPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: userId, username: "regular", email: "regular@example.com", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "Regular User", role: "USER", department_id: departmentId, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000003", username: "locked", password_hash: await bcrypt.hash("LockedPass123!", 4), display_name: "Locked", role: "USER", department_id: departmentId, status: "LOCKED", token_version: 1, created_at: now, updated_at: now },
  ];
  const users = new InMemoryUsers(records); const audits = new InMemoryAudits();
  const app = createApp({ users, authSessions, departments: new InMemoryDepartments([departmentId]), audits, masterData: new InMemoryMasterData(), adminAuthProvider, loginLimit, jwtSecret: secret, ...ttl, bcryptRounds: 4, defaultUserDepartmentName });
  return { app, users, audits };
}

async function login(app: ReturnType<typeof createApp>, username = "admin", password = "AdminPass123!") {
  return request(app).post("/api/v1/auth/login").send({ username, password });
}

describe("F01 authentication and user management", () => {
  let logSpy: jest.SpyInstance;
  beforeEach(() => { logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined); });
  afterEach(() => logSpy.mockRestore());

  it("keeps a genuinely active session past 15 minutes and rejects it after 5 idle minutes", async () => {
    const { app } = await fixture(20, undefined, undefined, { jwtTtl: "8h", jwtTtlSeconds: 28_800 });
    const startedAt = Date.now();
    const clock = jest.spyOn(Date, "now").mockReturnValue(startedAt);
    try {
      const session = await login(app, "regular", "UserPass123!");
      const otherSession = await login(app, "regular", "UserPass123!");
      const authorization = `Bearer ${session.body.data.access_token}`;
      const activity = (age: number) => request(app).post("/api/v1/auth/session/activity").set("authorization", authorization).send({ activity_age_ms: age });
      const me = () => request(app).get("/api/v1/auth/me").set("authorization", authorization);

      expect((await request(app).post("/api/v1/auth/session/activity").send({ activity_age_ms: 0 })).status).toBe(401);
      expect((await activity(-1)).status).toBe(400);
      expect((await activity(SESSION_IDLE_TIMEOUT_MS)).status).toBe(400);
      for (const minutes of [4, 8, 12, 16]) {
        clock.mockReturnValue(startedAt + minutes * 60_000);
        expect((await activity(0)).status).toBe(204);
      }
      expect((await me()).status).toBe(200);
      expect((await request(app).get("/api/v1/auth/me").set("authorization", `Bearer ${otherSession.body.data.access_token}`)).status).toBe(401);
      clock.mockReturnValue(startedAt + 16 * 60_000 + 500);
      expect((await activity(1000)).status).toBe(204);
      clock.mockReturnValue(startedAt + 21 * 60_000 - 1);
      expect((await me()).status).toBe(200);
      clock.mockReturnValue(startedAt + 21 * 60_000);
      expect((await me()).status).toBe(401);
      expect((await activity(0)).status).toBe(401);
    } finally {
      clock.mockRestore();
    }
  });

  it("logs in with normalized username, returns contract DTO and safe audit", async () => {
    const { app, audits } = await fixture(); const response = await login(app, "  ADMIN  ");
    expect(response.status).toBe(200); expect(response.body.data.token_type).toBe("Bearer"); expect(response.body.data.expires_in).toBe(900);
    expect(response.body.data.user).toEqual(expect.objectContaining({ id: adminId, username: "admin", role: "ADMIN", email: null, department_id: null }));
    expect(response.body.data.account_profile).toEqual({ display_name: "Admin", avatar_url: null });
    expect(response.body.data.user).not.toHaveProperty("password_hash"); expect(response.body.data.user).not.toHaveProperty("token_version");
    const decoded = jwt.verify(response.body.data.access_token, secret) as jwt.JwtPayload;
    expect(decoded).toEqual(expect.objectContaining({ sub: adminId, role: "ADMIN", token_version: 0, jti: expect.any(String), iat: expect.any(Number), exp: expect.any(Number) }));
    expect(JSON.stringify(audits.entries)).not.toContain("AdminPass123!"); expect(JSON.stringify(audits.entries)).not.toContain(response.body.data.access_token);
  });

  it("renews the same active session across API processes and beyond successive signed token deadlines", async () => {
    const sessions = new InMemoryAuthSessions();
    const { app } = await fixture(20, undefined, undefined, undefined, sessions);
    const other = (await fixture(20, undefined, undefined, undefined, sessions)).app;
    const startedAt = Math.floor(Date.now() / 1000) * 1000;
    const clock = jest.spyOn(Date, "now").mockReturnValue(startedAt);
    try {
      const first = (await login(app, "regular", "UserPass123!")).body.data.access_token as string;
      let current = first;
      const activity = (age = 0) => request(other).post("/api/v1/auth/session/activity").set("authorization", `Bearer ${current}`).send({ activity_age_ms: age });
      const me = (token = current) => request(other).get("/api/v1/auth/me").set("authorization", `Bearer ${token}`);
      for (const minute of [4, 8, 10, 14, 18, 20, 24, 28]) {
        clock.mockReturnValue(startedAt + minute * 60_000);
        const response = await activity();
        if ([10, 20].includes(minute)) {
          expect(response.status).toBe(200);
          expect(response.headers["cache-control"]).toBe("no-store");
          const renewed = response.body.data.access_token as string;
          expect(jwt.decode(renewed)).toMatchObject({ jti: (jwt.decode(first) as jwt.JwtPayload).jti, sub: userId, token_version: 0 });
          expect((jwt.decode(renewed) as jwt.JwtPayload).exp).toBeGreaterThan((jwt.decode(current) as jwt.JwtPayload).exp!);
          current = renewed;
        } else expect(response.status).toBe(204);
        expect((await me()).status).toBe(200);
      }
      expect((await me(first)).status).toBe(401);
      clock.mockReturnValue(startedAt + 32 * 60_000);
      expect((await me()).status).toBe(200);
      clock.mockReturnValue(startedAt + 33 * 60_000);
      expect((await activity()).status).toBe(401);
      expect((await me()).status).toBe(401);
    } finally { clock.mockRestore(); }
  });

  it("keeps JWT coverage through the idle window with a short configured TTL and revokes the entire session on logout", async () => {
    const { app } = await fixture(20, undefined, undefined, { jwtTtl: "2m", jwtTtlSeconds: 120 });
    const startedAt = Math.floor(Date.now() / 1000) * 1000;
    const clock = jest.spyOn(Date, "now").mockReturnValue(startedAt);
    try {
      const initial = (await login(app, "regular", "UserPass123!")).body.data;
      expect(initial.expires_in).toBe(360);
      clock.mockReturnValue(startedAt + 4 * 60_000);
      const renewed = await request(app).post("/api/v1/auth/session/activity").set("authorization", `Bearer ${initial.access_token}`).send({ activity_age_ms: 0 });
      expect(renewed.status).toBe(200);
      const logout = await request(app).post("/api/v1/auth/session/logout").set("authorization", `Bearer ${renewed.body.data.access_token}`);
      expect(logout.status).toBe(204);
      for (const token of [initial.access_token, renewed.body.data.access_token]) {
        expect((await request(app).get("/api/v1/auth/me").set("authorization", `Bearer ${token}`)).status).toBe(401);
        expect((await request(app).post("/api/v1/auth/session/activity").set("authorization", `Bearer ${token}`).send({ activity_age_ms: 0 })).status).toBe(401);
      }
    } finally { clock.mockRestore(); }
  });

  it("checks MongoDB credentials first and falls back to NKS only when they do not match", async () => {
    const authenticate = jest.fn(async (identifier: string, password: string) => {
      if (identifier === "admin@example.com" && password === "123456") return { displayName: "Admin from NKS", avatarUrl: "https://account.nks.vn/avatar/admin.png" };
      if (identifier === "regular@example.com" && password === "ExternalPass123!") return { displayName: "Regular from NKS" };
      return null;
    });
    const provider: AdminAuthProvider = { resolveLocalUsername: (identifier) => identifier === "admin@example.com" ? "admin" : identifier, requiresExternalAuth: (identifier) => identifier === "admin@example.com", authenticate };
    const { app } = await fixture(20, provider);
    const localAdminResponse = await login(app, "admin@example.com", "AdminPass123!");
    expect(localAdminResponse.status).toBe(200);
    expect(localAdminResponse.body.data.account_profile).toEqual({ display_name: "Admin", avatar_url: null });
    expect(authenticate).not.toHaveBeenCalled();

    const response = await login(app, "  ADMIN@EXAMPLE.COM  ", "123456");
    expect(response.status).toBe(200);
    expect(response.body.data.user.role).toBe("ADMIN");
    expect(jwt.verify(response.body.data.access_token, secret)).toEqual(expect.objectContaining({ sub: adminId, role: "ADMIN" }));
    expect(response.body.data.account_profile).toEqual({ display_name: "Admin from NKS", avatar_url: "https://account.nks.vn/avatar/admin.png" });
    expect(authenticate).toHaveBeenCalledWith("admin@example.com", "123456");

    const userResponse = await login(app, "regular", "UserPass123!");
    expect(userResponse.status).toBe(200);
    expect(userResponse.body.data.user).toEqual(expect.objectContaining({ username: "regular", role: "USER" }));
    expect(userResponse.body.data.account_profile).toEqual({ display_name: "Regular User", avatar_url: null });
    expect((await login(app, "regular@example.com", "ExternalPass123!")).status).toBe(200);
    expect((await login(app, "regular", "wrong-password")).status).toBe(401);
    expect(authenticate).toHaveBeenCalledTimes(3);
  });

  it("accepts the mapped admin's MongoDB password without calling NKS", async () => {
    const authenticate = jest.fn().mockResolvedValue(null);
    const { app } = await fixture(20, { resolveLocalUsername: (identifier) => identifier === "admin@example.com" ? "admin" : identifier, requiresExternalAuth: (identifier) => identifier === "admin@example.com", authenticate });
    expect((await login(app, "admin@example.com", "AdminPass123!")).status).toBe(200);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it("provisions an allowlisted NKS admin only after MongoDB has no matching account", async () => {
    const authenticate = jest.fn().mockResolvedValue({ displayName: "New NKS Admin", email: "new-admin@example.com" });
    const provider: AdminAuthProvider = { resolveLocalUsername: (identifier) => identifier, requiresExternalAuth: (identifier) => identifier === "new-admin@example.com", isAdminIdentifier: () => true, authenticate };
    const { app, users } = await fixture(20, provider);
    const response = await login(app, "new-admin@example.com", "NksPassword");
    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ role: "ADMIN", status: "ACTIVE", auth_source: "NKS", email: "new-admin@example.com" });
    expect(users.records.find((record) => record.email === "new-admin@example.com")).toBeDefined();
    expect(authenticate).toHaveBeenCalledWith("new-admin@example.com", "NksPassword");
  });

  it("provisions a missing NKS identifier as USER in the default finance department", async () => {
    const authenticate = jest.fn().mockResolvedValue({ displayName: "Unknown NKS User" });
    const provider: AdminAuthProvider = { resolveLocalUsername: (identifier) => identifier, requiresExternalAuth: () => true, isAdminIdentifier: () => false, authenticate };
    const { app, users } = await fixture(20, provider);
    const response = await login(app, "unknown@example.com", "NksPassword");
    expect(response.status).toBe(200);
    expect(authenticate).toHaveBeenCalledWith("unknown@example.com", "NksPassword");
    expect(response.body.data.user).toMatchObject({ role: "USER", department_id: departmentId, status: "ACTIVE", auth_source: "NKS", email: "unknown@example.com" });
    expect(jwt.verify(response.body.data.access_token, secret)).toEqual(expect.objectContaining({ role: "USER", department_id: departmentId }));
    expect(users.records.find((record) => record.email === "unknown@example.com")).toMatchObject({ role: "USER", department_id: departmentId });
  });

  it("does not provision an NKS USER when the configured default department is missing", async () => {
    const authenticate = jest.fn().mockResolvedValue({ displayName: "Unknown NKS User" });
    const provider: AdminAuthProvider = { resolveLocalUsername: (identifier) => identifier, requiresExternalAuth: () => true, isAdminIdentifier: () => false, authenticate };
    const { app, users } = await fixture(20, provider, "Phòng không tồn tại");
    const response = await login(app, "unknown@example.com", "NksPassword");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(users.records.find((record) => record.email === "unknown@example.com")).toBeUndefined();
  });

  it("lets an existing NKS user log in without resolving the default department", async () => {
    const authenticate = jest.fn().mockResolvedValue({ displayName: "Existing NKS User", email: "regular@example.com" });
    const provider: AdminAuthProvider = { resolveLocalUsername: (identifier) => identifier, requiresExternalAuth: () => true, isAdminIdentifier: () => false, authenticate };
    const { app } = await fixture(20, provider, "");
    const response = await login(app, "regular@example.com", "NksPassword");
    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ id: userId, role: "USER", department_id: departmentId, auth_source: "NKS" });
    expect(authenticate).toHaveBeenCalledWith("regular@example.com", "NksPassword");
  });

  it("lets NKS reactivate an externally managed local record and blocks local status changes afterward", async () => {
    const authenticate = jest.fn().mockResolvedValue({ displayName: "Active at NKS", email: "admin@example.com" });
    const provider: AdminAuthProvider = { resolveLocalUsername: () => "admin", requiresExternalAuth: () => true, authenticate };
    const { app, users } = await fixture(20, provider);
    users.records[0]!.status = "LOCKED";
    users.records[0]!.token_version = 1;
    const response = await login(app, "admin@example.com", "NksPassword");
    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ status: "ACTIVE", auth_source: "NKS", display_name: "Active at NKS", account_sync_status: "SYNCED", last_synced_at: expect.any(String) });
    const token = response.body.data.access_token as string;
    expect((await request(app).patch(`/api/v1/users/${adminId}/status`).set("Authorization", `Bearer ${token}`).send({ status: "LOCKED" })).status).toBe(409);
  });

  it("proxies all NKS profile operations and revokes the session after password change", async () => {
    const profile = { displayName: "NKS User", email: "admin@example.com", phone: "0900", idNumber: "001", idDate: "2024-01-01", idPlace: "Cục CSQLHC", cccdFrontUrl: "https://data.nks.vn/storage/front.jpg", cccdBackUrl: "https://data.nks.vn/storage/back.jpg" };
    const updatePassword = jest.fn().mockResolvedValue(undefined);
    const provider: AdminAuthProvider = {
      resolveLocalUsername: () => "admin", requiresExternalAuth: () => true,
      authenticate: jest.fn().mockResolvedValue({ ...profile, accessToken: "upstream-secret" }),
      getProfile: jest.fn().mockResolvedValue(profile),
      updateProfile: jest.fn().mockResolvedValue({ ...profile, displayName: "Tên mới" }),
      updatePassword,
      updateAvatar: jest.fn().mockResolvedValue({ ...profile, avatarUrl: "https://account.nks.vn/avatar/new.png" }),
      updateCccd: jest.fn().mockResolvedValue(profile),
    };
    const { app } = await fixture(20, provider);
    const loginResponse = await login(app, "admin@example.com", "NksPassword");
    const token = loginResponse.body.data.access_token as string;
    expect(loginResponse.body.data.account_profile).not.toHaveProperty("id_number");
    expect(loginResponse.body.data.account_profile).not.toHaveProperty("cccd_front_url");
    const headers = { Authorization: `Bearer ${token}` };
    const current = await request(app).get("/api/v1/auth/profile").set(headers);
    expect(current.status).toBe(200); expect(current.body.data).toMatchObject({ display_name: "NKS User", phone: "0900", id_number: "001", id_date: "2024-01-01", id_place: "Cục CSQLHC", cccd_front_url: "https://data.nks.vn/storage/front.jpg", cccd_back_url: "https://data.nks.vn/storage/back.jpg" });
    expect(JSON.stringify(current.body)).not.toContain("upstream-secret");
    jest.mocked(provider.getProfile!).mockRejectedValueOnce(new UnauthenticatedError("Phiên NKS đã hết hạn"));
    const expiredUpstream = await request(app).get("/api/v1/auth/profile").set(headers);
    expect(expiredUpstream.status).toBe(409);
    expect(expiredUpstream.body.error.code).toBe("NKS_SESSION_EXPIRED");
    expect((await request(app).get("/api/v1/auth/me").set(headers)).status).toBe(200);

    const updated = await request(app).patch("/api/v1/auth/profile").set(headers).send({ firstname: "Tên", lastname: "Mới" });
    expect(updated.status).toBe(200); expect(updated.body.data.display_name).toBe("Tên mới");
    for (const gender of ["0", "1", "male", "female"]) {
      const response = await request(app).patch("/api/v1/auth/profile").set(headers).send({ firstname: "Tên", lastname: "Mới", gender });
      expect(response.status).toBe(200);
      expect(provider.updateProfile).toHaveBeenLastCalledWith("upstream-secret", expect.objectContaining({ firstname: "Tên", lastname: "Mới", gender }));
    }
    const callCount = (provider.updateProfile as jest.Mock).mock.calls.length;
    for (const gender of ["other", "2", 0, null]) {
      expect((await request(app).patch("/api/v1/auth/profile").set(headers).send({ gender })).status).toBe(400);
    }
    expect((provider.updateProfile as jest.Mock).mock.calls).toHaveLength(callCount);
    expect((await request(app).patch("/api/v1/auth/profile").set(headers).send({ firstname: "Tên", lastname: "Mới", gender: "0" })).status).toBe(200);
    const avatar = await request(app).patch("/api/v1/auth/profile/avatar").set(headers).send({ avatar: "data:image/png;base64,YQ==" });
    expect(avatar.status).toBe(200); expect(avatar.body.data.avatar_url).toContain("/avatar/new.png");
    expect((await request(app).patch("/api/v1/auth/profile/cccd").set(headers).send({ front: "data:image/png;base64,YQ==", back: "data:image/png;base64,Yg==", number: "001" })).status).toBe(200);
    expect((await request(app).patch("/api/v1/auth/profile/password").set(headers).send({ old_password: "  old  ", password: " new - pass ", password_confirmation: "new-pass" })).status).toBe(204);
    expect(updatePassword).toHaveBeenCalledWith("upstream-secret", "old", "new-pass");
    expect((await request(app).get("/api/v1/auth/me").set(headers)).status).toBe(401);
  });

  it("validates profile mutations, requires authentication and rejects LOCAL accounts", async () => {
    const { app } = await fixture();
    expect((await request(app).get("/api/v1/auth/profile")).status).toBe(401);
    expect((await request(app).patch("/api/v1/auth/profile").send({ firstname: "An" })).status).toBe(401);
    const localToken = (await login(app)).body.data.access_token as string;
    expect((await request(app).get("/api/v1/auth/profile").set("Authorization", `Bearer ${localToken}`)).status).toBe(409);
    expect((await request(app).patch("/api/v1/auth/profile").set("Authorization", `Bearer ${localToken}`).send({ firstname: "An" })).status).toBe(409);
    expect((await request(app).patch("/api/v1/auth/profile/avatar").set("Authorization", `Bearer ${localToken}`).send({ avatar: "data:text/html;base64,YQ==" })).status).toBe(400);
    expect((await request(app).patch("/api/v1/auth/profile/password").set("Authorization", `Bearer ${localToken}`).send({ old_password: "old", password: "abcdef", password_confirmation: "different" })).status).toBe(400);
    expect((await request(app).patch("/api/v1/auth/profile/password").set("Authorization", `Bearer ${localToken}`).send({ old_password: "old", password: " a b ", password_confirmation: "ab" })).status).toBe(400);
  });

  it("rejects invalid NKS credentials and reports an unavailable NKS dependency", async () => {
    const invalid = await fixture(20, { resolveLocalUsername: () => "admin", requiresExternalAuth: () => true, authenticate: jest.fn().mockResolvedValue(null) });
    expect((await login(invalid.app, "admin", "WrongPass123!")).status).toBe(401);

    const unavailable = await fixture(20, { resolveLocalUsername: () => "admin", requiresExternalAuth: () => true, authenticate: jest.fn().mockRejectedValue(new DependencyUnavailableError()) });
    const response = await login(unavailable.app, "admin", "NksPassword123!");
    expect(response.status).toBe(503);
  });

  it.each([["admin", "WrongPass123!"], ["missing", "WrongPass123!"]])("uses the same generic error for invalid credentials", async (username, password) => {
    const { app } = await fixture(); const response = await login(app, username, password);
    expect(response.status).toBe(401); expect(response.body.error).toEqual({ code: "UNAUTHENTICATED", message: "Invalid username or password" });
  });

  it("rejects a locked user and enforces the configured login rate limit", async () => {
    const lockedFixture = await fixture(); expect((await login(lockedFixture.app, "locked", "LockedPass123!")).status).toBe(401);
    const limited = await fixture(1); await login(limited.app, "missing", "WrongPass123!"); const response = await login(limited.app, "missing", "WrongPass123!");
    expect(response.status).toBe(429); expect(response.body.error.code).toBe("TOO_MANY_REQUESTS");
  });

  it("serves /auth/me for a valid token and rejects expired, bad-signature and stale tokens", async () => {
    const { app, users } = await fixture(); const token = (await login(app)).body.data.access_token as string;
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`)).status).toBe(200);
    const expired = jwt.sign({ role: "ADMIN", token_version: 0 }, secret, { subject: adminId, expiresIn: -1 });
    const wrong = jwt.sign({ role: "ADMIN", token_version: 0 }, "different-secret-that-is-also-long-enough", { subject: adminId, expiresIn: 60 });
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${expired}`)).status).toBe(401);
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${wrong}`)).status).toBe(401);
    users.records[0]!.token_version += 1;
    expect((await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`)).status).toBe(401);
  });

  it("lets an admin create a user, rejects duplicates, inactive departments and extra fields", async () => {
    const { app } = await fixture(); const token = (await login(app)).body.data.access_token as string;
    const valid = { username: "  NEW.USER ", password: "Initial123!", display_name: " New User ", role: "USER", department_id: departmentId };
    const created = await request(app).post("/api/v1/users").set("Authorization", `Bearer ${token}`).send(valid);
    expect(created.status).toBe(201); expect(created.body.data).toEqual(expect.objectContaining({ username: "new.user", display_name: "New User" })); expect(created.body.data).not.toHaveProperty("password_hash");
    expect((await request(app).post("/api/v1/users").set("Authorization", `Bearer ${token}`).send(valid)).status).toBe(409);
    expect((await request(app).post("/api/v1/users").set("Authorization", `Bearer ${token}`).send({ ...valid, username: "another", department_id: "64b000000000000000000099" })).status).toBe(400);
    expect((await request(app).post("/api/v1/users").set("Authorization", `Bearer ${token}`).send({ ...valid, username: "extra", unexpected: true })).status).toBe(400);
  });

  it("returns 401 without auth, 403 for USER, 400 for malformed id and 404 for a missing user", async () => {
    const { app } = await fixture(); expect((await request(app).get("/api/v1/users")).status).toBe(401);
    const userToken = (await login(app, "regular", "UserPass123!")).body.data.access_token as string;
    expect((await request(app).get("/api/v1/users").set("Authorization", `Bearer ${userToken}`)).status).toBe(403);
    const adminToken = (await login(app)).body.data.access_token as string;
    expect((await request(app).get("/api/v1/users/not-an-id").set("Authorization", `Bearer ${adminToken}`)).status).toBe(400);
    expect((await request(app).get("/api/v1/users/64a000000000000000000099").set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });

  it("lists users with validated search, role filters, sorting and pagination", async () => {
    const { app } = await fixture(); const token = (await login(app)).body.data.access_token as string; const authorization = { Authorization: `Bearer ${token}` };
    const filtered = await request(app).get("/api/v1/users?query=regular%40example.com&role=USER&status=ACTIVE&sort_by=display_name&sort_order=asc&page=1&limit=10").set(authorization);
    expect(filtered.status).toBe(200); expect(filtered.body.meta).toEqual({ page: 1, limit: 10, total: 1, total_pages: 1 });
    expect(filtered.body.data).toEqual([expect.objectContaining({ id: userId, username: "regular", email: "regular@example.com", role: "USER" })]);
    expect((await request(app).get("/api/v1/users?role=OWNER").set(authorization)).status).toBe(400);
    expect((await request(app).get(`/api/v1/users/${userId}`).set(authorization)).body.data).toEqual(expect.objectContaining({ id: userId, account_sync_status: "NOT_APPLICABLE", avatar_url: null }));
  });

  it("revokes a user's token immediately when the account is locked", async () => {
    const { app } = await fixture(); const adminToken = (await login(app)).body.data.access_token as string; const userToken = (await login(app, "regular", "UserPass123!")).body.data.access_token as string;
    const locked = await request(app).patch(`/api/v1/users/${userId}/status`).set("Authorization", `Bearer ${adminToken}`).send({ status: "LOCKED" });
    expect(locked.status).toBe(200); expect(locked.body.data.status).toBe("LOCKED"); expect((await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${userToken}`)).status).toBe(401);
  });

  it("does not lock or demote the last active admin", async () => {
    const { app } = await fixture(); const token = (await login(app)).body.data.access_token as string;
    expect((await request(app).patch(`/api/v1/users/${adminId}/status`).set("Authorization", `Bearer ${token}`).send({ status: "LOCKED" })).status).toBe(409);
    expect((await request(app).patch(`/api/v1/users/${adminId}`).set("Authorization", `Bearer ${token}`).send({ role: "USER", department_id: departmentId })).status).toBe(409);
  });
});
