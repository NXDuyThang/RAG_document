import { NextResponse } from "next/server";
import { isLoginBody, LoginBodyTooLargeError, readLoginBody, resolveLoginEndpoint, resolveLoginProxyTimeout } from "./loginProxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function loginEndpoint(): string | null {
  const configuredBase = process.env.API_BASE_URL?.trim()
    || process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return resolveLoginEndpoint(configuredBase, process.env.NODE_ENV === "production");
}

export async function POST(request: Request) {
  const endpoint = loginEndpoint();
  if (!endpoint) {
    return NextResponse.json(
      { error: { code: "AUTH_SERVICE_NOT_CONFIGURED", message: "Authentication service is not configured" } },
      { status: 503 },
    );
  }

  let loginBody: unknown;
  try {
    loginBody = await readLoginBody(request);
  } catch (error) {
    if (error instanceof LoginBodyTooLargeError) {
      return NextResponse.json(
        { error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" } },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Request body is invalid" } },
      { status: 400 },
    );
  }
  if (!isLoginBody(loginBody)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Request body is invalid" } },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(loginBody),
      cache: "no-store",
      signal: AbortSignal.timeout(resolveLoginProxyTimeout(process.env.LOGIN_PROXY_TIMEOUT_MS)),
    });
    const responseBody = await response.arrayBuffer();
    const headers = new Headers({ "content-type": response.headers.get("content-type") ?? "application/json", "cache-control": "no-store" });
    const retryAfter = response.headers.get("Retry-After");
    if (retryAfter) headers.set("Retry-After", retryAfter);
    return new Response(responseBody, {
      status: response.status,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_SERVICE_UNAVAILABLE", message: "Authentication service is unavailable" } },
      { status: 503 },
    );
  }
}
