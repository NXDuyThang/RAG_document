export const DEFAULT_LOGIN_REQUEST_TIMEOUT_MS = 50_000;

export class LoginRequestTimeoutError extends Error {
  constructor() {
    super("Login request timed out");
    this.name = "LoginRequestTimeoutError";
  }
}

export async function requestLogin(
  username: string,
  password: string,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_LOGIN_REQUEST_TIMEOUT_MS,
  );

  try {
    return await (options.fetchImpl ?? fetch)("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) throw new LoginRequestTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
