import { NksAdminAuthProvider } from "../../src/infrastructure/nks/NksAdminAuthProvider";

describe("NksAdminAuthProvider", () => {
  const originalFetch = global.fetch;
  const config = { loginUrl: "https://account.nks.vn/api/nks/user/login", timeoutMs: 1000, primaryIdentifier: "admin@example.com", allowedIdentifiers: ["admin@example.com", "second@example.com"], localAdminUsername: "admin" };

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("posts the documented multipart fields and accepts a response containing an access token", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { access_token: "upstream-token", user: { full_name: "NKS Admin", avatar_url: "https://account.nks.vn/avatar/admin.png" } } }) });
    global.fetch = fetchMock as typeof fetch;
    const provider = new NksAdminAuthProvider(config);

    await expect(provider.authenticate("admin@example.com", "Secret123!")).resolves.toEqual({ displayName: "NKS Admin", avatarUrl: "https://account.nks.vn/avatar/admin.png" });
    expect(fetchMock).toHaveBeenCalledWith("https://account.nks.vn/api/nks/user/login", expect.objectContaining({
      method: "POST",
      headers: { accept: "application/json" },
      body: expect.any(FormData),
      signal: expect.any(AbortSignal),
    }));
    const body = fetchMock.mock.calls[0]![1]!.body as FormData;
    expect(Object.fromEntries(body.entries())).toEqual({ username: "admin@example.com", password: "Secret123!", fbtoken: "", system: "NKS", device: "Web", ip_address: "", location: "" });
  });

  it.each([
    { success: false, code: 401, error: "Invalid credentials" },
    { success: true, data: { user: { name: "Missing token" } } },
  ])("rejects a 2xx response that does not prove authentication", async (responseBody) => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => responseBody }) as typeof fetch;
    await expect(new NksAdminAuthProvider(config).authenticate("admin@example.com", "wrong-password")).resolves.toBeNull();
  });

  it.each([400, 401, 403])("treats upstream status %s as invalid credentials", async (status) => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status }) as typeof fetch;
    const provider = new NksAdminAuthProvider(config);
    await expect(provider.authenticate("admin@example.com", "wrong-password")).resolves.toBeNull();
  });

  it("maps network and server failures to dependency unavailable", async () => {
    const provider = new NksAdminAuthProvider(config);
    global.fetch = jest.fn().mockRejectedValue(new Error("network details")) as typeof fetch;
    await expect(provider.authenticate("admin@example.com", "Secret123!")).rejects.toMatchObject({ statusCode: 503, code: "DEPENDENCY_UNAVAILABLE" });
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 }) as typeof fetch;
    await expect(provider.authenticate("admin@example.com", "Secret123!")).rejects.toMatchObject({ statusCode: 503, code: "DEPENDENCY_UNAVAILABLE" });
  });

  it("aborts a request that exceeds the configured timeout", async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    })) as typeof fetch;
    const provider = new NksAdminAuthProvider({ ...config, timeoutMs: 50 });
    const verification = provider.authenticate("admin@example.com", "Secret123!");
    const assertion = expect(verification).rejects.toMatchObject({ statusCode: 503, code: "DEPENDENCY_UNAVAILABLE" });
    await jest.advanceTimersByTimeAsync(50);
    await assertion;
  });

  it("maps the configured NKS Admin and preserves other identifiers for local lookup", () => {
    const provider = new NksAdminAuthProvider(config);
    expect(provider.resolveLocalUsername(" ADMIN@EXAMPLE.COM ")).toBe("admin");
    expect(provider.requiresExternalAuth(" ADMIN@EXAMPLE.COM ")).toBe(true);
    expect(provider.resolveLocalUsername(" Someone@Example.com ")).toBe("someone@example.com");
    expect(provider.requiresExternalAuth("someone@example.com")).toBe(false);
    expect(provider.resolveLocalUsername(" SECOND@EXAMPLE.COM ")).toBe("second@example.com");
    expect(provider.requiresExternalAuth(" SECOND@EXAMPLE.COM ")).toBe(true);
  });
});
