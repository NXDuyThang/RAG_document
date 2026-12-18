import { buildLoginUrl, currentProtectedDestination, postLoginDestination, safeReturnTo, workspaceDestination } from "../../../web/src/components/authNavigation";

describe("authenticated return navigation", () => {
  const location = { pathname: "/documents/64d000000000000000000001", search: "?view=text", hash: "#details" } as Location;

  it("preserves the exact protected document destination through login", () => {
    const destination = currentProtectedDestination(location);
    expect(destination).toBe("/documents/64d000000000000000000001?view=text#details");
    expect(buildLoginUrl(location)).toBe(`/login?returnTo=${encodeURIComponent(destination!)}`);
    expect(postLoginDestination(destination, "USER")).toBe(destination);
  });

  it("preserves the user's share-management destination through login", () => {
    const sharesLocation = { pathname: "/shares", search: "?state=active", hash: "" } as Location;
    const destination = currentProtectedDestination(sharesLocation);
    expect(destination).toBe("/shares?state=active");
    expect(postLoginDestination(destination, "USER")).toBe(destination);
  });

  it.each([
    "/profile",
    "/documents/submissions",
    "/shares",
    "/admin/metrics",
    "/admin/documents",
    "/admin/documents/submissions",
    "/admin/users",
    "/admin/users/64a000000000000000000004",
    "/admin/departments",
    "/admin/categories",
    "/admin/audit-logs"
  ])("preserves chapter 4 protected destination %s through login", (pathname) => {
    const target = { pathname, search: "?page=2", hash: "#details" };
    const destination = pathname + target.search + target.hash;
    const role = pathname.startsWith("/admin/") ? "ADMIN" : "USER";
    expect(buildLoginUrl(target)).toBe(`/login?returnTo=${encodeURIComponent(destination)}`);
    expect(postLoginDestination(destination, role)).toBe(destination);
  });

  it.each(["/login", "/s/example", "/public/documents/example"])("keeps %s public", (pathname) => {
    expect(currentProtectedDestination({ pathname, search: "", hash: "" })).toBeNull();
  });

  it("uses the dedicated login route when there is no protected destination", () => {
    const publicLocation = { pathname: "/", search: "", hash: "" } as Location;
    expect(currentProtectedDestination(publicLocation)).toBeNull();
    expect(buildLoginUrl(publicLocation)).toBe("/login");
  });

  it("rejects external, protocol-relative, login-loop and unknown destinations", () => {
    expect(safeReturnTo("https://attacker.example/documents/1", "USER")).toBeNull();
    expect(safeReturnTo("//attacker.example/documents/1", "USER")).toBeNull();
    expect(safeReturnTo("/", "USER")).toBeNull();
    expect(safeReturnTo("/login", "USER")).toBeNull();
    expect(safeReturnTo("/untrusted", "USER")).toBeNull();
  });

  it("does not send a regular user into an Admin route and keeps role defaults", () => {
    expect(postLoginDestination("/admin/documents/1", "USER")).toBe("/documents");
    expect(postLoginDestination(undefined, "ADMIN")).toBe("/admin/users");
    expect(postLoginDestination("/admin/documents/1", "ADMIN")).toBe("/admin/documents/1");
  });

  it.each(["/documents", "/ask"])("chooses the workspace by role for %s", (path) => {
    const adminPath = `/admin${path}`;
    expect(workspaceDestination(path, "ADMIN")).toBe(adminPath);
    expect(postLoginDestination(path, "ADMIN")).toBe(adminPath);
    expect(workspaceDestination(path, "USER")).toBe(path);
    expect(postLoginDestination(path, "USER")).toBe(path);
    expect(workspaceDestination(path, null)).toBe(path);
  });

  it.each(["/documents?view=bookmarks", "/documents/1?view=text#details", "/shares"])("preserves the explicit internal destination %s for Admin", (path) => {
    expect(workspaceDestination(path, "ADMIN")).toBe(path);
    expect(postLoginDestination(path, "ADMIN")).toBe(path);
  });
});
