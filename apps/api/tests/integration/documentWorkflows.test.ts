import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import type { DocumentWorkflows } from "../../src/infrastructure/mongodb/documentWorkflows";
import { NotFoundError } from "../../src/common/errors/AppError";
import { ConflictError } from "../../src/common/errors/httpErrors";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryUsers, InMemoryDepartments, InMemoryAudits } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";
import { documentVersionFixture, versionDocumentId as id } from "../helpers/documentVersionFixture";

async function fixture() {
  const now = new Date(), password_hash = await bcrypt.hash("TestPass123!", 4);
  const admin: UserRecord = { id: "64a000000000000000000001", username: "admin", display_name: "Admin", password_hash, role: "ADMIN", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };
  const user: UserRecord = { ...admin, id: "64a000000000000000000002", username: "user", role: "USER" };
  const users = new InMemoryUsers([admin, user]);
  const follows = new Set<string>();
  let trashed = false;
  const workflows: DocumentWorkflows = {
    purge: async (target, actor, at) => {
      if (!trashed || target !== id || at.getTime() !== now.getTime()) throw new NotFoundError("missing");
      trashed = false;
    },
    trashList: async () => ({more:false,items:trashed ? [{id,title:"Example",purge_started:false,deleted_at:now.toISOString()}] : []}),
    move: async (target,actor,restore) => {
      if (target !== id || restore !== trashed) throw new NotFoundError("missing");
      trashed = !restore;
    },
    follow: async (target,actor,value) => {
      if (target !== id || trashed) throw new NotFoundError("missing");
      if (value) follows.add(actor.id);
      if (value === false) follows.delete(actor.id);
      return follows.has(actor.id);
    },
    feedback: async () => ({counts:{OTHER:1},items:[],more:false}),
    review: async (target,actor,updated) => {
      if (target !== id) throw new NotFoundError("missing");
      if (updated !== now.toISOString()) throw new ConflictError("changed");
    }
  };
  const app = createApp({ users, departments: new InMemoryDepartments([]), audits: new InMemoryAudits(), masterData: new InMemoryMasterData(), workflows, bcryptRounds: 4 });
  const login = async (username: string) => ({Authorization:"Bearer " + (await request(app).post("/api/v1/auth/login").send({username,password:"TestPass123!"})).body.data.access_token});
  return { api:request(app), admin:await login("admin"), user:await login("user"), now };
}
const path = "/api/v1/documents/" + id;
test("trash and restore only for admin, repeated commands do not duplicate documents",async()=>{
  const {api,admin,user} = await fixture();
  await api.get("/api/v1/admin/trash").expect(401);
  await api.post(path+"/trash").set(user).expect(403);
  await api.post(path+"/trash").set(admin).send({extra:true}).expect(400);
  await api.post(path+"/trash").set(admin).expect(200);
  await api.post(path+"/trash").set(admin).expect(404);
  expect((await api.get("/api/v1/admin/trash").set(admin)).body.data.items).toHaveLength(1);
  await api.get(path+"/follow").set(user).expect(404);
  await api.post(path+"/restore").set(user).expect(403);
  await api.post(path+"/restore").set(admin).expect(200);
  await api.post(path+"/restore").set(admin).expect(404);
});
test("follow is scoped to the account and repeatable",async()=>{
  const {api,user,admin} = await fixture();
  await api.get(path+"/follow").expect(401);
  await api.put(path+"/follow").set(user).send({following:"true"}).expect(400);
  for (const following of [true,true,false]) {
    await api.put(path+"/follow").set(user).send({following}).expect(200);
    expect((await api.get(path+"/follow").set(user)).body.data.following).toBe(following);
    expect((await api.get(path+"/follow").set(admin)).body.data.following).toBe(false);
  }
});
test("negative feedback triage enforces role, reason, stale check and id",async()=>{
  const {api,admin,user,now} = await fixture(), url="/api/v1/admin/feedback";
  await api.get(url).expect(401);
  await api.get(url).set(user).expect(403);
  await api.get(url+"?reason=UNKNOWN").set(admin).expect(400);
  await api.get(url+"?reason=OTHER&reviewed=false").set(admin).expect(200);
  const input={updated_at:now.toISOString(),reviewed:true};
  await api.patch(url+"/"+id).set(user).send(input).expect(403);
  await api.patch(url+"/"+id).set(admin).send(input).expect(200);
  await api.patch(url+"/"+id).set(admin).send({...input,updated_at:new Date(0).toISOString()}).expect(409);
  await api.patch(url+"/000000000000000000000000").set(admin).send(input).expect(404);
});
test("comparison accepts Admin and users authorized for both file revisions",async()=>{
  const f=await documentVersionFixture(), api=request(f.app), url=path+"/versions/compare";
  const admin={Authorization:"Bearer "+f.adminToken};
  await api.get(url+"?from=0&to=1").expect(401);
  await api.get(url+"?from=0&to=1").set("Authorization","Bearer "+f.userToken).expect(404);
  await api.get(url+"?from=0&to=0").set(admin).expect(400);
  await api.get(url+"?from=0&to=2").set(admin).expect(404);
  await f.upload({name:"first.txt",mime:"text/plain",content:Buffer.from("one\ntwo")}).expect(202);
  f.original.status="READY";
  await f.upload({name:"second.txt",mime:"text/plain",version:"3.0",expected:f.original.updated_at.toISOString(),content:Buffer.from("one\nthree")}).expect(202);
  const result=await api.get(url+"?from=1&to=2").set(admin).expect(200);
  expect(result.body.data.changes.added.items).toEqual([{line:2,text:"three"}]);
  expect(result.body.data.changes.removed.items).toEqual([{line:2,text:"two"}]);
  f.original.status="READY";
  const authorized = await api.get(url+"?from=1&to=2").set("Authorization","Bearer "+f.userToken).expect(200);
  expect(authorized.body.data).toEqual(result.body.data);
});

test("purge requires admin, valid id and exact deletion timestamp", async()=>{
  const {api,admin,user,now}=await fixture();
  const route="/api/v1/admin/trash/"+id, body={deleted_at:now.toISOString()};
  await api.delete(route).send(body).expect(401);
  await api.delete(route).set(user).send(body).expect(403);
  await api.delete("/api/v1/admin/trash/not-an-id").set(admin).send(body).expect(400);
  await api.delete(route).set(admin).send({deleted_at:"bad"}).expect(400);
  await api.delete(route).set(admin).send(body).expect(404);
  await api.post(path+"/trash").set(admin).expect(200);
  await api.delete(route).set(admin).send({deleted_at:new Date(0).toISOString()}).expect(404);
  await api.delete(route).set(admin).send(body).expect(200);
  await api.delete(route).set(admin).send(body).expect(404);
  await api.post(path+"/restore").set(admin).expect(404);
});
