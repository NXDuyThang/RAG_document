import { readDemoUserPasswords } from "../../src/scripts/demoUsersConfig";

describe("demo user seed configuration", () => {
  it("accepts two valid, distinct passwords", () => {
    expect(readDemoUserPasswords({ DEMO_ADMIN_PASSWORD: "AdminDemo123!", DEMO_EMPLOYEE_PASSWORD: "UserDemo123!" })).toEqual({
      admin: "AdminDemo123!",
      employee: "UserDemo123!",
    });
  });

  it.each([
    [{ DEMO_EMPLOYEE_PASSWORD: "UserDemo123!" }, "DEMO_ADMIN_PASSWORD"],
    [{ DEMO_ADMIN_PASSWORD: "short", DEMO_EMPLOYEE_PASSWORD: "UserDemo123!" }, "DEMO_ADMIN_PASSWORD"],
    [{ DEMO_ADMIN_PASSWORD: "SamePassword123!", DEMO_EMPLOYEE_PASSWORD: "SamePassword123!" }, "different passwords"],
  ])("rejects invalid seed credentials", (source, message) => {
    expect(() => readDemoUserPasswords(source)).toThrow(message);
  });
});
