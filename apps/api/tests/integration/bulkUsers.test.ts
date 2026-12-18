import bcrypt from "bcrypt";
import request from "supertest";
import { MAX_BULK_USERS } from "@document-rag/contracts";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryUsers, InMemoryAudits, InMemoryDepartments } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

const department = "64b000000000000000000001", adminId = "64a000000000000000000001";
const input = (username = "newuser") => ({ username, display_name: "Synthetic user", password: "PrivatePass123!", role: "USER", department_id: department });
async function fixture() {
  const now = new Date(), hash = await bcrypt.hash("LoginPass123!", 4);
  const admin: UserRecord = { id: adminId, username: "admin", display_name: "Admin", password_hash: hash, role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
  const users = new InMemoryUsers([admin, { ...admin, id: "64a000000000000000000002", username: "regular", role: "USER", department_id: department }]);
  const audits = new InMemoryAudits();
  const app = createApp({ users, departments: new InMemoryDepartments([department]), audits, masterData: new InMemoryMasterData(), jwtSecret: "bulk-users-test-secret-at-least-32-characters", bcryptRounds: 4 });
  const token = async (username: string) => (await request(app).post("/api/v1/auth/login").send({ username, password: "LoginPass123!" })).body.data.access_token as string;
  const adminToken = await token("admin"), userToken = await token("regular");
  const submit = (rows: unknown[], access = adminToken) => request(app).post("/api/v1/users/bulk").set("authorization", `Bearer ${access}`).send({ users: rows });
  return { app, users, audits, admin, adminToken, userToken, submit };
}

test("creates local users in the repository, hashes passwords and permits login without returning secrets", async () => {
  const f = await fixture(); const response = await f.submit([input("USER01"), { ...input("admin02"), role: "ADMIN", department_id: undefined }]);
  expect(response.status).toBe(200); expect(response.body.data).toMatchObject({ created_count: 2, failed_count: 0 });
  const saved = await f.users.findByUsername("user01");
  expect(saved).toMatchObject({ auth_source: "LOCAL", status: "ACTIVE", token_version: 0, created_by: adminId, department_id: department });
  expect(await bcrypt.compare("PrivatePass123!", saved!.password_hash)).toBe(true);
  expect(saved!.password_hash).not.toBe("PrivatePass123!");
  expect(JSON.stringify(response.body)).not.toMatch(/password|PrivatePass|token_version/);
  expect(response.headers["cache-control"]).toContain("no-store");
  expect((await request(f.app).post("/api/v1/auth/login").send({ username: "user01", password: "PrivatePass123!" })).status).toBe(200);
});

test("requires a live Admin session", async () => {
  const f = await fixture();
  expect((await request(f.app).post("/api/v1/users/bulk").send({ users: [input()] })).status).toBe(401);
  expect((await f.submit([input()], f.userToken)).status).toBe(403);
  expect((await f.submit([input()], "invalid")).status).toBe(401);
  expect(await f.users.findByUsername("newuser")).toBeNull();
});

test.each([[], Array.from({ length: MAX_BULK_USERS + 1 }, () => input()), [{ ...input(), password: "short" }], [{ ...input(), role: "OWNER" }], [{ ...input(), auth_source: "NKS" }], [{ ...input(), username: "bad name" }]].map(rows => ({ rows })))("validates the entire body before writing: case %#", async ({ rows }) => {
  const f = await fixture(); expect((await f.submit(rows)).status).toBe(400); expect(f.users.records).toHaveLength(2);
});

test("reports duplicate usernames/emails per row and safely handles replays", async () => {
  const f = await fixture(); const rows = [{ ...input(), email: "one@example.com" }, input(), { ...input("other"), email: "one@example.com" }];
  const first = await f.submit(rows);
  expect(first.body.data.results.map((row: { status: string }) => row.status)).toEqual(["CREATED", "CONFLICT", "CONFLICT"]);
  expect((await f.submit(rows)).body.data).toMatchObject({ created_count: 0, failed_count: 3 });
  expect(f.users.records).toHaveLength(3);
});

test("missing/inactive departments fail only their rows and never create orphan users", async () => {
  const f = await fixture(); const result = await f.submit([{ ...input("missing"), department_id: "64b000000000000000000099" }, { ...input("nodept"), department_id: undefined }, input("valid")]);
  expect(result.body.data.results.map((r: { status: string }) => r.status)).toEqual(["INVALID", "INVALID", "CREATED"]);
  expect(await f.users.findByUsername("missing")).toBeNull();
});

test("concurrent duplicate requests commit only one account", async () => {
  const f = await fixture(); const results = await Promise.all([f.submit([input()]), f.submit([input()])]);
  expect(results.reduce((sum, r) => sum + r.body.data.created_count, 0)).toBe(1);
  expect(f.users.records.filter(u => u.username === "newuser")).toHaveLength(1);
});

test("rejects unknown query/body metadata and rate limits repeated batches", async () => {
  const f = await fixture();
  expect((await request(f.app).post("/api/v1/users/bulk?admin=true").set("authorization", `Bearer ${f.adminToken}`).send({ users: [input()] })).status).toBe(400);
  expect((await request(f.app).post("/api/v1/users/bulk").set("authorization", `Bearer ${f.adminToken}`).send({ users: [input()], created_by: adminId })).status).toBe(400);
  let lastStatus = 0;
  for (let i = 0; i < 10; i++) lastStatus = (await f.submit([])).status;
  expect(lastStatus).toBe(429); expect(f.users.records).toHaveLength(2);
});

test("isolates a repository failure without exposing its details or losing successful rows", async () => {
  const f = await fixture();
  jest.spyOn(f.users, "create").mockRejectedValueOnce(new Error("private database detail"));
  const response = await f.submit([input("failed"), input("saved")]);
  expect(response.body.data.results.map((r: { status: string }) => r.status)).toEqual(["FAILED", "CREATED"]);
  expect(JSON.stringify(response.body)).not.toContain("private database detail");
});

test("stops further writes if the Admin is locked during the batch", async () => {
  const f = await fixture(); const create = f.users.create.bind(f.users);
  jest.spyOn(f.users, "create").mockImplementation(async value => { const result = await create(value); f.admin.status = "LOCKED"; return result; });
  expect((await f.submit([input("first"), input("second")])).status).toBe(401);
  expect(await f.users.findByUsername("first")).not.toBeNull(); expect(await f.users.findByUsername("second")).toBeNull();
});

test("does not misreport a committed user as failed when audit writing fails", async () => {
  const f = await fixture(); const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(f.audits, "write").mockRejectedValue(new Error("private backend detail"));
  try {
    expect((await f.submit([input()])).body.data.created_count).toBe(1);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/PrivatePass|private backend detail/);
  } finally { log.mockRestore(); }
});
