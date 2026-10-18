import { NksAdminAuthProvider } from "../../src/infrastructure/nks/NksAdminAuthProvider";

describe("NksAdminAuthProvider", () => {
  const originalFetch = global.fetch;
  const config = {
    loginUrl: "https://account.nks.vn/api/nks/user/login", profileUrl: "https://account.nks.vn/api/nks/user",
    updateProfileUrl: "https://account.nks.vn/api/nks/user/updateInfo", updatePasswordUrl: "https://account.nks.vn/api/nks/user/updatePass",
    updateAvatarUrl: "https://account.nks.vn/api/nks/user/updateAvatar", updateCccdUrl: "https://account.nks.vn/api/nks/user/updateCccd", mediaBaseUrl: "https://data.nks.vn/storage/",
    timeoutMs: 1000, uploadTimeoutMs: 60000, primaryIdentifier: "admin@example.com", allowedIdentifiers: ["admin@example.com", "second@example.com"], localAdminUsername: "admin",
  };

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("posts the documented multipart fields and accepts a response containing an access token", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { access_token: "upstream-token", user: { full_name: "NKS Admin", avatar_url: "https://account.nks.vn/avatar/admin.png" } } }) });
    const log = jest.fn();
    global.fetch = fetchMock as typeof fetch;
    const provider = new NksAdminAuthProvider(config, log);

    await expect(provider.authenticate("admin@example.com", "Secret123!")).resolves.toEqual({ displayName: "NKS Admin", avatarUrl: "https://account.nks.vn/avatar/admin.png", accessToken: "upstream-token" });
    expect(fetchMock).toHaveBeenCalledWith("https://account.nks.vn/api/nks/user/login", expect.objectContaining({
      method: "POST",
      headers: { accept: "application/json" },
      body: expect.any(FormData),
      signal: expect.any(AbortSignal),
    }));
    const body = fetchMock.mock.calls[0]![1]!.body as FormData;
    expect(Object.fromEntries(body.entries())).toEqual({ username: "admin@example.com", password: "Secret123!", fbtoken: "", system: "NKS", device: "Web", ip_address: "", location: "" });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "https://account.nks.vn/api/nks/user", expect.objectContaining({
      method: "POST",
      headers: { accept: "application/json" },
      body: expect.any(FormData),
    }));
    const profileBody = fetchMock.mock.calls[1]![1]!.body as FormData;
    expect(Object.fromEntries(profileBody.entries())).toEqual({ access_token: "upstream-token" });
    expect(log).toHaveBeenCalledWith({ event: "nks_auth_succeeded", login_status: 200, profile_status: 200 });
  });

  it("maps the local Admin alias back to the configured NKS identifier", async () => {
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: "upstream-token" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ "User Info": { name: "NKS Admin" } }) });
    global.fetch = fetchMock as typeof fetch;

    await expect(new NksAdminAuthProvider(config).authenticate(" ADMIN ", "Secret123!")).resolves.toMatchObject({ displayName: "NKS Admin" });

    const loginBody = fetchMock.mock.calls[0]![1]!.body as FormData;
    expect(Object.fromEntries(loginBody.entries())).toMatchObject({ username: "admin@example.com", password: "Secret123!" });
  });

  it("logs a safe rejection reason without credentials or upstream bodies", async () => {
    const log = jest.fn();
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: false, message: "sensitive upstream text" }) }) as typeof fetch;
    await expect(new NksAdminAuthProvider(config, log).authenticate("admin@example.com", "Secret123!")).resolves.toBeNull();
    expect(log).toHaveBeenCalledWith({ event: "nks_auth_rejected", stage: "login", reason: "missing_access_token", upstream_status: 200 });
    expect(JSON.stringify(log.mock.calls)).not.toContain("admin@example.com");
    expect(JSON.stringify(log.mock.calls)).not.toContain("Secret123!");
    expect(JSON.stringify(log.mock.calls)).not.toContain("sensitive upstream text");
  });

  it("prefers the current User Info profile returned by NKS", async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: { access_token: "upstream-token", user: { name: "Stale name" } } }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ "User Info": { firstname: "An", lastname: "Nguyễn", email: "an@example.com", phone: "0900000000", intro: "Xin chào", gender: "male", dob: "2000-01-02", pob: "Hà Nội", avatar: "https://account.nks.vn/avatar/an.png", id_number: "001", id_date: "2024-01-01", id_place: "Cục CSQLHC", cccd_front: "profiles/front.jpg", back: "https://data.nks.vn/storage/profiles/back.jpg" } }) }) as typeof fetch;
    await expect(new NksAdminAuthProvider(config).authenticate("an@example.com", "secret")).resolves.toEqual({
      displayName: "An Nguyễn", firstname: "An", lastname: "Nguyễn", avatarUrl: "https://account.nks.vn/avatar/an.png", email: "an@example.com", phone: "0900000000", intro: "Xin chào", gender: "male", dob: "2000-01-02", pob: "Hà Nội", idNumber: "001", idDate: "2024-01-01", idPlace: "Cục CSQLHC", cccdFrontUrl: "https://data.nks.vn/storage/profiles/front.jpg", cccdBackUrl: "https://data.nks.vn/storage/profiles/back.jpg", accessToken: "upstream-token",
    });
  });

  it("drops non-HTTP profile and identity image URLs", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ "User Info": { avatar: "javascript:alert(1)", cccd_front: "data:text/html;base64,YQ==", cccd_back: "file:///secret" } }) }) as typeof fetch;
    await expect(new NksAdminAuthProvider(config).getProfile("token")).resolves.toEqual({});
  });

  it.each([401, 403])("rejects login when the profile token is refused with %s", async (status) => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: "upstream-token" }) })
      .mockResolvedValueOnce({ ok: false, status }) as typeof fetch;
    await expect(new NksAdminAuthProvider(config).authenticate("admin@example.com", "secret")).resolves.toBeNull();
  });

  it("rejects a 2xx profile response that reports an application error", async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: "upstream-token" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "error", message: "Account unavailable" }) }) as typeof fetch;
    await expect(new NksAdminAuthProvider(config).authenticate("admin@example.com", "secret")).resolves.toBeNull();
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

  it("proxies profile, password, avatar and CCCD updates with the NKS token", async () => {
    const profileBody = { "User Info": { name: "Updated User", avatar: "https://account.nks.vn/avatar/new.png" } };
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => profileBody })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => profileBody })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => profileBody });
    global.fetch = fetchMock as typeof fetch;
    const provider = new NksAdminAuthProvider(config);
    await expect(provider.updateProfile("token", { firstname: "An", phone: "0900" })).resolves.toMatchObject({ displayName: "Updated User" });
    await expect(provider.updatePassword("token", "old", "new-pass")).resolves.toBeUndefined();
    await expect(provider.updateAvatar("token", "data:image/png;base64,YQ==")).resolves.toMatchObject({ avatarUrl: "https://account.nks.vn/avatar/new.png" });
    await expect(provider.updateCccd("token", { front: "front", back: "back", number: "001" })).resolves.toMatchObject({ displayName: "Updated User" });
    expect(fetchMock.mock.calls[0]![0]).toBe(config.updateProfileUrl);
    expect(fetchMock.mock.calls[2]![0]).toBe(config.updatePasswordUrl);
    expect(fetchMock.mock.calls[3]![0]).toBe(config.updateAvatarUrl);
    expect(fetchMock.mock.calls[5]![0]).toBe(config.updateCccdUrl);
    const expectedBodies = [
      { firstname: "An", phone: "0900", access_token: "token" },
      { access_token: "token" },
      { access_token: "token", old_password: "old", password: "new-pass" },
      { access_token: "token", avatar: "data:image/png;base64,YQ==" },
      { access_token: "token" },
      { front: "front", back: "back", number: "001", access_token: "token" },
      { access_token: "token" },
    ];
    fetchMock.mock.calls.forEach((call, index) => {
      expect(call[1]!.headers).toEqual({ accept: "application/json" });
      expect(call[1]!.body).toBeInstanceOf(FormData);
      expect(Object.fromEntries((call[1]!.body as FormData).entries())).toEqual(expectedBodies[index]);
    });
  });

  it.each([["male", "0"], ["female", "1"], ["0", "0"], ["1", "1"]])("sends gender %s as the NKS code %s together with profile names", async (inputGender, expectedGender) => {
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ success: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ "User Info": { firstname: "Nguyễn", lastname: "An", gender: Number(expectedGender) } }) });
    global.fetch = fetchMock as typeof fetch;
    await expect(new NksAdminAuthProvider(config).updateProfile("token", { firstname: "Nguyễn", lastname: "An", gender: inputGender }))
      .resolves.toMatchObject({ firstname: "Nguyễn", lastname: "An", gender: expectedGender });
    expect(Object.fromEntries((fetchMock.mock.calls[0]![1]!.body as FormData).entries()))
      .toEqual({ access_token: "token", firstname: "Nguyễn", lastname: "An", gender: expectedGender });
  });

  it("rejects unsupported gender before calling NKS", async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as typeof fetch;
    await expect(new NksAdminAuthProvider(config).updateProfile("token", { gender: "2" }))
      .rejects.toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });
    expect(fetchMock).not.toHaveBeenCalled();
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

  it("accepts an empty successful response from an NKS update endpoint", async () => {
    const fetchMock = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 204, json: async () => { throw new Error("empty"); } })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ "User Info": { name: "Updated User" } }) });
    global.fetch = fetchMock as typeof fetch;
    const provider = new NksAdminAuthProvider(config);
    await expect(provider.updateCccd("token", { front: "front", back: "back" })).resolves.toMatchObject({ displayName: "Updated User" });
  });

  it("maps the NKS HTTP 500 token error to an expired login session", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ success: false, code: 500, error: "Token is invalid", message: "Token" }),
    }) as typeof fetch;
    const provider = new NksAdminAuthProvider(config);
    await expect(provider.updateCccd("expired-token", { front: "front", back: "back" })).rejects.toMatchObject({
      statusCode: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("maps the configured NKS Admin and preserves other identifiers for local lookup", () => {
    const provider = new NksAdminAuthProvider(config);
    expect(provider.resolveLocalUsername(" ADMIN@EXAMPLE.COM ")).toBe("admin");
    expect(provider.requiresExternalAuth(" ADMIN@EXAMPLE.COM ")).toBe(true);
    expect(provider.requiresExternalAuth(" ADMIN ")).toBe(true);
    expect(provider.resolveLocalUsername(" Someone@Example.com ")).toBe("someone@example.com");
    expect(provider.requiresExternalAuth("someone@example.com")).toBe(true);
    expect(provider.resolveLocalUsername(" SECOND@EXAMPLE.COM ")).toBe("second@example.com");
    expect(provider.requiresExternalAuth(" SECOND@EXAMPLE.COM ")).toBe(true);
    expect(provider.isAdminIdentifier("someone@example.com")).toBe(false);
    expect(provider.isAdminIdentifier(" SECOND@EXAMPLE.COM ")).toBe(true);
  });
});
