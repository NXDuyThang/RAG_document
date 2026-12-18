import bcrypt from "bcrypt";
import request from "supertest";
import type { NotificationDto } from "@document-rag/contracts";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import type { NotificationRepository } from "../../src/domain/notifications/types";
import { NotFoundError } from "../../src/common/errors/AppError";
import { InMemoryUsers, InMemoryDepartments, InMemoryAudits } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

class Inbox implements NotificationRepository {
  reads = new Set<string>();
  events: Array<NotificationDto & { owner: string }> = [];
  async ensureIndexes() {}
  async list(actor: UserRecord, page: number, limit: number) {
    const data = this.events.filter(n => n.owner === actor.id).map(({ owner: _owner, ...n }) => ({ ...n, read: this.reads.has(`${actor.id}:${n.id}`) }));
    return { data: data.slice((page - 1) * limit, page * limit), total: data.length, unread: data.filter(n => !n.read).length };
  }
  async markRead(actor: UserRecord, ids: string[]) {
    if (ids.some(id => !this.events.some(n => n.id === id && n.owner === actor.id))) throw new NotFoundError("Không tìm thấy thông báo");
    ids.forEach(id => this.reads.add(`${actor.id}:${id}`));
  }
}
async function fixture() {
  const now = new Date(), password_hash = await bcrypt.hash("TestPass123!", 4);
  const admin: UserRecord = { id: "64a000000000000000000001", username: "admin", display_name: "Admin", password_hash, role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
  const user: UserRecord = { ...admin, id: "64a000000000000000000002", username: "user", role: "USER" };
  const users = new InMemoryUsers([admin, user]), notifications = new Inbox();
  const base = { document_id: "64c000000000000000000001", document_title: "Tài liệu mẫu", message: "", created_at: now.toISOString(), read: false };
  notifications.events = [
    { ...base, id: `${base.document_id}:SUBMITTED:0:0`, kind: "SUBMITTED", title: "Đã gửi tài liệu", href: "/documents/submissions", owner: user.id },
    { ...base, id: `${base.document_id}:REVIEW_REQUESTED:0:0`, kind: "REVIEW_REQUESTED", title: "Có tài liệu chờ duyệt", href: "/admin/documents/submissions", owner: admin.id },
  ];
  const app = createApp({ users, departments: new InMemoryDepartments([]), audits: new InMemoryAudits(), masterData: new InMemoryMasterData(), notifications, bcryptRounds: 4 });
  const login = async (username: string) => (await request(app).post("/api/v1/auth/login").send({ username, password: "TestPass123!" })).body.data.access_token as string;
  return { app, users, user, admin, notifications, userToken: await login("user"), adminToken: await login("admin") };
}

test("user and admin each receive only their inbox with private pagination and unread count", async () => {
  const f = await fixture();
  for (const [token, kind] of [[f.userToken, "SUBMITTED"], [f.adminToken, "REVIEW_REQUESTED"]]) {
    const response = await request(f.app).get("/api/v1/notifications?limit=1").set("authorization", `Bearer ${token}`);
    expect(response.status).toBe(200); expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body.data).toHaveLength(1); expect(response.body.data[0].kind).toBe(kind);
    expect(response.body.data[0]).not.toHaveProperty("owner"); expect(response.body.meta).toMatchObject({ total: 1, unread: 1, total_pages: 1 });
  }
});
test("read state persists per account, duplicate ids and concurrent repeated requests are idempotent", async () => {
  const f = await fixture(), id = f.notifications.events[0]!.id;
  const mark = () => request(f.app).post("/api/v1/notifications/read").set("authorization", `Bearer ${f.userToken}`).send({ ids: [id, id] });
  expect((await Promise.all([mark(), mark()])).map(r => r.status)).toEqual([204, 204]);
  expect(f.notifications.reads.size).toBe(1);
  const own = await request(f.app).get("/api/v1/notifications").set("authorization", `Bearer ${f.userToken}`);
  expect(own.body.meta.unread).toBe(0); expect(own.body.data[0].read).toBe(true);
  const admin = await request(f.app).get("/api/v1/notifications").set("authorization", `Bearer ${f.adminToken}`);
  expect(admin.body.meta.unread).toBe(1);
});
test("foreign, missing and stale events return 404 and do not partially mark a batch", async () => {
  const f = await fixture(), own = f.notifications.events[0]!.id, foreign = f.notifications.events[1]!.id;
  for (const ids of [[foreign], [own, "64c000000000000000000099:READY:0:1"], ["64c000000000000000000001:READY:0:1"]]) {
    expect((await request(f.app).post("/api/v1/notifications/read").set("authorization", `Bearer ${f.userToken}`).send({ ids })).status).toBe(404);
  }
  expect(f.notifications.reads.size).toBe(0);
});
test("anonymous, locked, revoked and deleted-account sessions cannot read or modify notifications", async () => {
  const f = await fixture();
  expect((await request(f.app).get("/api/v1/notifications")).status).toBe(401);
  expect((await request(f.app).post("/api/v1/notifications/read").send({ ids: [f.notifications.events[0]!.id] })).status).toBe(401);
  f.user.status = "LOCKED";
  expect((await request(f.app).get("/api/v1/notifications").set("authorization", `Bearer ${f.userToken}`)).status).toBe(401);
  f.user.status = "ACTIVE"; f.user.token_version++;
  expect((await request(f.app).post("/api/v1/notifications/read").set("authorization", `Bearer ${f.userToken}`).send({ ids: [f.notifications.events[0]!.id] })).status).toBe(401);
  f.users.records.splice(f.users.records.indexOf(f.user), 1);
  expect((await request(f.app).get("/api/v1/notifications").set("authorization", `Bearer ${f.userToken}`)).status).toBe(401);
});
test("invalid pagination, actor spoofing, unknown event types and oversized batches are rejected", async () => {
  const f = await fixture(), auth = { authorization: `Bearer ${f.userToken}` };
  for (const query of ["page=0", "limit=51", "page=1.2", "user_id=64a000000000000000000001", "unread=true"]) expect((await request(f.app).get(`/api/v1/notifications?${query}`).set(auth)).status).toBe(400);
  for (const body of [{ ids: [] }, { ids: ["invalid"] }, { ids: ["64c000000000000000000001:SECRET:0:0"] }, { ids: Array(51).fill(f.notifications.events[0]!.id) }, { ids: [f.notifications.events[0]!.id], user_id: f.admin.id }]) expect((await request(f.app).post("/api/v1/notifications/read").set(auth).send(body)).status).toBe(400);
});
