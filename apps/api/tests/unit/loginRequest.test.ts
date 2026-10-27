import { DEFAULT_LOGIN_REQUEST_TIMEOUT_MS, LoginRequestTimeoutError, requestLogin } from "../../../web/src/app/loginRequest";

describe("browser login request", () => {
  afterEach(() => jest.useRealTimers());

  it("posts a username without an at sign and returns the response", async () => {
    const response = new Response(null, { status: 401 });
    const fetchImpl = jest.fn().mockResolvedValue(response);

    await expect(requestLogin("invalidemail", "secret", { fetchImpl })).resolves.toBe(response);
    expect(fetchImpl).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ username: "invalidemail", password: "secret" }),
      signal: expect.any(AbortSignal),
    }));
  });

  it("aborts a stalled request so the form can leave its busy state", async () => {
    jest.useFakeTimers();
    const fetchImpl = jest.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));

    const pending = requestLogin("invalidemail", "secret", { timeoutMs: 1_000, fetchImpl });
    jest.advanceTimersByTime(1_000);

    await expect(pending).rejects.toBeInstanceOf(LoginRequestTimeoutError);
  });

  it("keeps the default browser timeout finite", () => {
    expect(DEFAULT_LOGIN_REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
    expect(DEFAULT_LOGIN_REQUEST_TIMEOUT_MS).toBeLessThanOrEqual(60_000);
  });
});
