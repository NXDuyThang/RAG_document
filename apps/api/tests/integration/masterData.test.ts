import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const secret = "master-data-integration-secret-long-enough";
const departmentId = "64b000000000000000000001";
const inactiveDepartmentId = "64b000000000000000000002";
const categoryId = "64c000000000000000000001";
const inactiveCategoryId = "64c000000000000000000002";

async function fixture() {
  const now = new Date("2026-08-17T00:00:00.000Z");
  const users: UserRecord[] = [
    { id: "64a000000000000000000001", username: "admin", password_hash: await bcrypt.hash("AdminPass123!", 4), display_name: "Admin", role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
    { id: "64a000000000000000000002", username: "user", password_hash: await bcrypt.hash("UserPass123!", 4), display_name: "User", role: "USER", department_id: departmentId, status: "ACTIVE", token_version: 0, created_at: now, updated_at: now },
  ];
  const masters = new InMemoryMasterData(
    [
      { id: departmentId, name: "Tổ chức", code: "TCHC", status: "ACTIVE", created_at: now, updated_at: now },
      { id: inactiveDepartmentId, name: "Cũ", code: "OLD", status: "INACTIVE", created_at: now, updated_at: now },
    ],
    [
      { id: categoryId, name: "Quy trình", code: "QUY_TRINH", status: "ACTIVE", created_at: now, updated_at: now },
      { id: inactiveCategoryId, name: "Cũ", code: "OLD_CATEGORY", status: "INACTIVE", created_at: now, updated_at: now },
    ],
    new Map([[departmentId, { users: true }]]),
  );
  return { app: createApp({ users: new InMemoryUsers(users), departments: new InMemoryDepartments([departmentId]), audits: new InMemoryAudits(), masterData: masters, jwtSecret: secret, jwtTtl: "15m", jwtTtlSeconds: 900, bcryptRounds: 4 }), masters };
}

async function token(app: ReturnType<typeof createApp>, username: "admin" | "user") {
  const password = username === "admin" ? "AdminPass123!" : "UserPass123!";
  return (await request(app).post("/api/v1/auth/login").send({ username, password })).body.data.access_token as string;
}

describe("F02 department and category APIs", () => {
  let logSpy: jest.SpyInstance;
  beforeEach(() => { logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined); });
  afterEach(() => logSpy.mockRestore());

  it("requires authentication and lets USER read only active master data", async () => {
    const { app } = await fixture();
    expect((await request(app).get("/api/v1/departments")).status).toBe(401);
    const userToken = await token(app, "user");
    const departments = await request(app).get("/api/v1/departments?status=INACTIVE").set("Authorization", `Bearer ${userToken}`);
    const categories = await request(app).get("/api/v1/categories").set("Authorization", `Bearer ${userToken}`);
    expect(departments.body.data.map((item: { id: string }) => item.id)).toEqual([departmentId]);
    expect(categories.body.data.map((item: { id: string }) => item.id)).toEqual([categoryId]);
    expect((await request(app).get(`/api/v1/departments/${inactiveDepartmentId}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/categories/${inactiveCategoryId}`).set("Authorization", `Bearer ${userToken}`)).status).toBe(404);
  });

  it("lets ADMIN create normalized master data and rejects invalid or duplicate requests", async () => {
    const { app } = await fixture(); const adminToken = await token(app, "admin");
    const created = await request(app).post("/api/v1/departments").set("Authorization", `Bearer ${adminToken}`).send({ name: "  Công nghệ  ", code: "  cntt " });
    expect(created.status).toBe(201); expect(created.body.data).toEqual(expect.objectContaining({ name: "Công nghệ", code: "CNTT", status: "ACTIVE" }));
    expect((await request(app).post("/api/v1/departments").set("Authorization", `Bearer ${adminToken}`).send({ name: "Lặp", code: "cntt" })).status).toBe(409);
    expect((await request(app).post("/api/v1/departments").set("Authorization", `Bearer ${adminToken}`).send({ name: "Sai", code: "A", unexpected: true })).status).toBe(400);
    expect((await request(app).post("/api/v1/departments").set("Authorization", `Bearer ${adminToken}`).send({ name: "Con", code: "CHILD", parent_id: "64b000000000000000000099" })).status).toBe(400);

    const category = await request(app).post("/api/v1/categories").set("Authorization", `Bearer ${adminToken}`).send({ name: " Biểu mẫu ", code: " bieu_mau ", description: " Dùng nội bộ " });
    expect(category.status).toBe(201); expect(category.body.data).toEqual(expect.objectContaining({ code: "BIEU_MAU", description: "Dùng nội bộ" }));
    expect((await request(app).post("/api/v1/categories").set("Authorization", `Bearer ${adminToken}`).send({ name: "Lặp", code: "bieu_mau" })).status).toBe(409);
  });

  it("rejects USER writes, missing resources and deactivation of a department in use", async () => {
    const { app } = await fixture(); const userToken = await token(app, "user"); const adminToken = await token(app, "admin");
    expect((await request(app).post("/api/v1/categories").set("Authorization", `Bearer ${userToken}`).send({ name: "X", code: "XX" })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/departments/${inactiveDepartmentId}`).set("Authorization", `Bearer ${userToken}`).send({ status: "ACTIVE" })).status).toBe(403);
    expect((await request(app).patch("/api/v1/departments/64b000000000000000000099").set("Authorization", `Bearer ${adminToken}`).send({ name: "Missing" })).status).toBe(404);
    expect((await request(app).patch(`/api/v1/departments/${departmentId}`).set("Authorization", `Bearer ${adminToken}`).send({ status: "INACTIVE" })).status).toBe(409);
  });

  it("lets ADMIN lock and reopen a department that is not in use", async () => {
    const { app, masters } = await fixture(); const adminToken = await token(app, "admin");
    const opened = await request(app).patch(`/api/v1/departments/${inactiveDepartmentId}`).set("Authorization", `Bearer ${adminToken}`).send({ status: "ACTIVE" });
    expect(opened.status).toBe(200);
    expect(opened.body.data.status).toBe("ACTIVE");

    const locked = await request(app).patch(`/api/v1/departments/${inactiveDepartmentId}`).set("Authorization", `Bearer ${adminToken}`).send({ status: "INACTIVE" });
    expect(locked.status).toBe(200);
    expect(locked.body.data.status).toBe("INACTIVE");
    expect(masters.departments.find((item) => item.id === inactiveDepartmentId)?.status).toBe("INACTIVE");

    expect((await request(app).patch(`/api/v1/departments/${inactiveDepartmentId}`).set("Authorization", `Bearer ${adminToken}`).send({ status: "LOCKED" })).status).toBe(400);
  });

  it("updates records idempotently without reusing inactive codes", async () => {
    const { app } = await fixture(); const adminToken = await token(app, "admin");
    const first = await request(app).patch(`/api/v1/categories/${categoryId}`).set("Authorization", `Bearer ${adminToken}`).send({ name: "Quy trình mới" });
    const retry = await request(app).patch(`/api/v1/categories/${categoryId}`).set("Authorization", `Bearer ${adminToken}`).send({ name: "Quy trình mới" });
    expect(first.status).toBe(200); expect(retry.status).toBe(200); expect(retry.body.data.name).toBe("Quy trình mới");
    expect((await request(app).post("/api/v1/categories").set("Authorization", `Bearer ${adminToken}`).send({ name: "Không tái dùng", code: "OLD_CATEGORY" })).status).toBe(409);
  });
});
