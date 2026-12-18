export type AuthenticatedRole = "ADMIN" | "USER";

const protectedRoutePrefixes = ["/documents", "/history", "/profile", "/ask", "/shares", "/admin"];

export function currentProtectedDestination(location: Pick<Location, "pathname" | "search" | "hash">): string | null {
  const destination = `${location.pathname}${location.search}${location.hash}`;
  return protectedRoutePrefixes.some((prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`))
    ? destination
    : null;
}

export function buildLoginUrl(location: Pick<Location, "pathname" | "search" | "hash">): string {
  const destination = currentProtectedDestination(location);
  return destination ? `/login?returnTo=${encodeURIComponent(destination)}` : "/login";
}

export function safeReturnTo(value: unknown, role: AuthenticatedRole): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value, "https://document-rag.invalid");
    if (url.origin !== "https://document-rag.invalid" || url.pathname === "/") return null;
    if (!protectedRoutePrefixes.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) return null;
    if (role !== "ADMIN" && (url.pathname === "/admin" || url.pathname.startsWith("/admin/"))) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function workspaceDestination(destination: string, role: AuthenticatedRole | null): string {
  if (role === "ADMIN" && (destination === "/documents" || destination === "/ask")) {
    return `/admin${destination}`;
  }
  return destination;
}

export function postLoginDestination(value: unknown, role: AuthenticatedRole): string {
  const destination = safeReturnTo(value, role);
  return destination ? workspaceDestination(destination, role) : role === "ADMIN" ? "/admin/users" : "/documents";
}
