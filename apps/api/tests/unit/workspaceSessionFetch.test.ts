import { workspaceSessionFetch } from "../../../web/src/components/workspaceSessionFetch";

const api = new URL("https://api.example.test/api/v1");
const page = "https://portal.example.test/documents";
const token = (sub: string, jti: string, exp: number) => `mock.${Buffer.from(JSON.stringify({ sub, jti, exp, token_version: 0 })).toString("base64url")}.mock`;
const original = token("account-a", "session-a", 60);
const renewed = token("account-a", "session-a", 120);

test("uses a renewed JWT for captured same-session headers without changing the request body", async () => {
  const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockResolvedValue(new Response(null, { status: 204 }));
  const fetcher = workspaceSessionFetch(request, () => renewed, jest.fn(), api, page);
  await fetcher(`${api}/documents`, { method: "POST", headers: { Authorization: `Bearer ${original}` }, body: "payload" });
  expect(new Headers(request.mock.calls[0]![1]?.headers).get("authorization")).toBe(`Bearer ${renewed}`);
  expect(request.mock.calls[0]![1]?.body).toBe("payload");
});

test("does not replace credentials across sessions or destination origins", async () => {
  const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockResolvedValue(new Response(null, { status: 401 }));
  const expired = jest.fn();
  const otherSession = workspaceSessionFetch(request, () => token("account-a", "session-b", 120), expired, api, page);
  await otherSession(`${api}/documents`, { headers: { authorization: `Bearer ${original}` } });
  const fetcher = workspaceSessionFetch(request, () => renewed, expired, api, page);
  await fetcher("https://other.example.test/api/v1/documents", { headers: { authorization: `Bearer ${original}` } });
  expect(request.mock.calls.map(([, init]) => new Headers(init?.headers).get("authorization"))).toEqual([`Bearer ${original}`, `Bearer ${original}`]);
  expect(expired).not.toHaveBeenCalled();
});

test("retries a read rejected while renewal is completing and sends no duplicate mutation", async () => {
  for (const method of ["GET", "POST"]) {
    let current = original;
    const request = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>().mockImplementationOnce(async () => { current = renewed; return new Response(null, { status: 401 }); });
    request.mockResolvedValue(new Response(null, { status: 204 }));
    const expired = jest.fn();
    const fetcher = workspaceSessionFetch(request, () => current, expired, api, page);
    const result = await fetcher(`${api}/documents`, { method, headers: { authorization: `Bearer ${original}` } });
    expect(request).toHaveBeenCalledTimes(method === "GET" ? 2 : 1);
    expect(result.status).toBe(method === "GET" ? 204 : 401);
    expect(expired).not.toHaveBeenCalled();
  }
});
