import { DEFAULT_LOCAL_API_BASE_URL, DEFAULT_LOGIN_PROXY_TIMEOUT_MS, isLoginBody, LoginBodyTooLargeError, readLoginBody, resolveLoginEndpoint, resolveLoginProxyTimeout } from "../../../web/src/app/api/auth/login/loginProxy";

it("bounds the login stream even without a content length", async () => {
  const payload = { username: "user", password: "mat-khau" };
  await expect(readLoginBody(new Request("http://localhost/login", { method: "POST", body: JSON.stringify(payload) }))).resolves.toEqual(payload);
  await expect(readLoginBody(new Request("http://localhost/login", { method: "POST", body: " ".repeat(8193) }))).rejects.toBeInstanceOf(LoginBodyTooLargeError);
});
import { AUTH_SERVICE_MESSAGE, INVALID_CREDENTIALS_MESSAGE, loginErrorMessage } from "../../../web/src/app/loginError";

describe("Vercel login proxy", () => {
  it("builds the Express login endpoint from the configured HTTPS API base", () => {
    expect(resolveLoginEndpoint(" https://api.example.com/api/v1 ", true))
      .toBe("https://api.example.com/api/v1/auth/login");
  });

  it.each([undefined, "", "not-a-url", "http://api.example.com/api/v1", "file:///api/v1"])(
    "rejects a missing or unsafe production API base: %s",
    (configuredBase) => expect(resolveLoginEndpoint(configuredBase, true)).toBeNull(),
  );

  it("allows HTTP only for local development", () => {
    expect(resolveLoginEndpoint("http://localhost:4000/api/v1", false))
      .toBe("http://localhost:4000/api/v1/auth/login");
  });

  it("uses the local API when Next development cannot load the monorepo root env file", () => {
    expect(resolveLoginEndpoint(undefined, false))
      .toBe(`${DEFAULT_LOCAL_API_BASE_URL}/auth/login`);
  });

  it.each(["localhost", "127.0.0.1", "[::1]"])("allows HTTP loopback in a local production build: %s", (host) => {
    expect(resolveLoginEndpoint(`http://${host}:4000/api/v1`, true))
      .toBe(`http://${host}:4000/api/v1/auth/login`);
  });

  it("uses a bounded configurable timeout for Render cold starts", () => {
    expect(resolveLoginProxyTimeout("60000")).toBe(60_000);
    expect(resolveLoginProxyTimeout("1000")).toBe(1_000);
    expect(resolveLoginProxyTimeout(undefined)).toBe(DEFAULT_LOGIN_PROXY_TIMEOUT_MS);
    expect(resolveLoginProxyTimeout("999")).toBe(DEFAULT_LOGIN_PROXY_TIMEOUT_MS);
    expect(resolveLoginProxyTimeout("60001")).toBe(DEFAULT_LOGIN_PROXY_TIMEOUT_MS);
    expect(resolveLoginProxyTimeout("invalid")).toBe(DEFAULT_LOGIN_PROXY_TIMEOUT_MS);
  });

  it("accepts the strict login request shape", () => {
    expect(isLoginBody({ username: "admin@example.com", password: "secret" })).toBe(true);
  });

  it.each([
    null,
    {},
    { username: "ab", password: "secret" },
    { username: "admin user", password: "secret" },
    { username: "admin", password: "" },
    { username: "admin", password: "secret", token: "unexpected" },
  ])("rejects an invalid login request: %p", (body) => {
    expect(isLoginBody(body)).toBe(false);
  });
});

describe("login error presentation", () => {
  it("shows invalid credentials only for an authentication rejection", () => {
    expect(loginErrorMessage(401)).toBe(INVALID_CREDENTIALS_MESSAGE);
  });

  it.each([404, 500, 502, 503])("shows service unavailable for infrastructure status %s", (status) => {
    expect(loginErrorMessage(status)).toBe(AUTH_SERVICE_MESSAGE);
  });

  it("keeps validation and rate-limit failures distinct", () => {
    expect(loginErrorMessage(400)).toContain("không hợp lệ");
    expect(loginErrorMessage(429)).toContain("quá nhiều lần");
  });
});
