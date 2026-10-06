import { buildLoginUrl, currentProtectedDestination, postLoginDestination, safeReturnTo } from "../../../web/src/components/authNavigation";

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
});
