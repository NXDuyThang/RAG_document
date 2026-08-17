import bcrypt from "bcrypt";
import { AuthService } from "../../src/domain/auth/AuthService";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";

describe("AuthService", () => {
  it("increments token_version when password, role or department changes", async () => {
    const now = new Date(); const department = "64b000000000000000000001";
    const admin: UserRecord = { id: "64a000000000000000000001", username: "admin", password_hash: await bcrypt.hash("AdminPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
    const user: UserRecord = { id: "64a000000000000000000002", username: "user", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User", role: "USER", department_id: department, status: "ACTIVE", token_version: 2, created_at: now, updated_at: now };
    const service = new AuthService(new InMemoryUsers([admin, user]), new InMemoryDepartments([department]), new InMemoryAudits(), { jwtSecret: "unit-test-secret-that-is-at-least-32-chars", jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 });
    const updated = await service.updateUser(user.id, { password: "ChangedPass123!" }, admin, "request-id");
    expect(updated.token_version).toBe(3); expect(await bcrypt.compare("ChangedPass123!", updated.password_hash)).toBe(true);
  });
});
