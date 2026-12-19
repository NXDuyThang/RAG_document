import { renewedAccessToken } from "./sessionRecovery";

export const workspaceApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");

export function workspaceSessionFetch(fetchRequest: typeof fetch, currentToken: () => string | null, expired: () => void, api: URL, pageUrl: string): typeof fetch {
  return async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), pageUrl);
    if (url.origin !== api.origin || !url.pathname.startsWith(`${api.pathname}/`) || url.pathname.startsWith(`${api.pathname}/auth/session/`)) {
      return fetchRequest(input, init);
    }

    const headers = new Headers(init?.headers ?? request?.headers);
    const authorization = headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) return fetchRequest(input, init);
    let sentToken = authorization.slice(7);
    const latestToken = currentToken();
    if (latestToken && renewedAccessToken(sentToken, latestToken)) sentToken = latestToken;

    headers.set("authorization", `Bearer ${sentToken}`);
    const response = await fetchRequest(input, { ...init, headers });
    if (response.status !== 401) return response;

    const updatedToken = currentToken();
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    if (updatedToken && renewedAccessToken(sentToken, updatedToken) && (method === "GET" || method === "HEAD")) {
      headers.set("authorization", `Bearer ${updatedToken}`);
      const retried = await fetchRequest(input, { ...init, headers });
      if (retried.status === 401 && currentToken() === updatedToken) expired();
      return retried;
    }
    if (updatedToken === sentToken) expired();
    return response;
  };
}
