import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import type { AuditListFilter, UserRecord } from "../../src/domain/auth/types";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

class ReadableAudits extends InMemoryAudits {
  users: UserRecord[] = [];
  resources = new Map<string,{ name: string; code: string }>();
  hook?: () => void;
  async list(filter: AuditListFilter) {
    const contains=(text:string|undefined,query:string)=>text?.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))??false;
    const rows=this.entries.map((e,i)=>{const actor=this.users.find(u=>u.id===e.actor_user_id),resource=e.resource_id?this.resources.get(e.resource_id):undefined;return {...e,id:String(i),actor_username:actor?.username??null,resource_name:resource?.name??null,resource_code:resource?.code??null};}).filter(e=>(!filter.action||e.action===filter.action)&&(!filter.outcome||e.outcome===filter.outcome)&&(!filter.actor_user_id||e.actor_user_id===filter.actor_user_id)&&(!filter.resource_id||e.resource_id===filter.resource_id)&&(!filter.resource_type||e.resource_type.toLowerCase()===filter.resource_type)&&(!filter.actor_query||this.users.some(u=>u.id===e.actor_user_id&&(contains(u.display_name,filter.actor_query!)||contains(u.username,filter.actor_query!))))&&(!filter.resource_query||contains(e.resource_name??undefined,filter.resource_query)||contains(e.resource_code??undefined,filter.resource_query))&&(!filter.from||e.created_at>=new Date(filter.from))&&(!filter.to||e.created_at<=new Date(filter.to))).reverse();
    this.hook?.();
    return {entries:rows.slice((filter.page-1)*filter.limit,filter.page*filter.limit),total:rows.length};
  }
}
async function fixture() {
  const now=new Date(),password_hash=await bcrypt.hash("TestPass123!",4);
  const admin:UserRecord={id:"64a000000000000000000001",username:"admin",display_name:"Admin thử",role:"ADMIN",status:"ACTIVE",token_version:0,password_hash,created_at:now,updated_at:now};
  const user:UserRecord={...admin,id:"64a000000000000000000002",username:"user",role:"USER"};
  const users=new InMemoryUsers([admin,user]),audits=new ReadableAudits();
  audits.users=[admin,user];audits.resources.set("64c000000000000000000001",{name:"Báo cáo thực tập",code:"BCTT"});
  const app=createApp({users,departments:new InMemoryDepartments([]),audits,masterData:new InMemoryMasterData(),bcryptRounds:4});
  const login=async(username:string)=>(await request(app).post("/api/v1/auth/login").send({username,password:"TestPass123!"})).body.data.access_token;
  const adminToken=await login("admin"),userToken=await login("user");audits.entries.length=0;
  await audits.write({actor_user_id:admin.id,action:"DOCUMENT_UPLOADED",resource_type:"document",resource_id:"64c000000000000000000001",request_id:"safe-request",outcome:"SUCCESS",metadata:{password:"must-not-leak",title:"private-title"},created_at:new Date("2026-12-01T08:00:00Z")});
  await audits.write({action:"LOGIN",resource_type:"auth",request_id:"safe-login",outcome:"FAILURE",created_at:new Date("2026-12-02T08:00:00Z")});
  const read=(query="",token=adminToken)=>request(app).get(`/api/v1/audit-logs${query}`).set("authorization",`Bearer ${token}`);
  return {app,admin,users,audits,adminToken,userToken,read};
}
test("admin sees paginated audit events and actor names without metadata or secrets",async()=>{
  const f=await fixture(),r=await f.read("?limit=1&page=2");expect(r.status).toBe(200);expect(r.headers["cache-control"]).toBe("private, no-store");
  expect(r.body.meta).toMatchObject({total:2,total_pages:2});expect(r.body.data[0]).toMatchObject({actor_name:"Admin thử",action:"DOCUMENT_UPLOADED",request_id:"safe-request"});
  expect(JSON.stringify(r.body)).not.toMatch(/metadata|password|must-not-leak|private-title|password_hash/);
  expect((await f.read("?limit=1&page=2")).body).toEqual(r.body);
});
test("audit filters use exact action, result, actor and inclusive dates; unknown resources produce empty list",async()=>{
  const f=await fixture();const r=await f.read(`?action=DOCUMENT_UPLOADED&outcome=SUCCESS&actor_user_id=${f.admin.id}&from=2026-12-01T08:00:00Z&to=2026-12-01T08:00:00Z`);
  expect(r.status).toBe(200);expect(r.body.meta.total).toBe(1);
  expect((await f.read("?resource_id=64c000000000000000000099")).body.data).toEqual([]);
});
test("audit access rejects anonymous and non-admin accounts before listing",async()=>{
  const f=await fixture(),spy=jest.spyOn(f.audits,"list");
  expect((await request(f.app).get("/api/v1/audit-logs")).status).toBe(401);
  expect((await f.read("",f.userToken)).status).toBe(403);expect(spy).not.toHaveBeenCalled();
});
test.each(["?page=0","?page=501","?limit=101","?outcome=OK","?actor_user_id=wrong","?action=.%2A","?metadata=secret","?from=invalid","?from=2026-12-02T00:00:00Z&to=2026-12-01T00:00:00Z"])("audit rejects invalid query %s",async query=>{const f=await fixture();expect((await f.read(query)).status).toBe(400);});
test("admin role revoked during list receives no event data",async()=>{
  const f=await fixture();f.audits.hook=()=>{f.admin.role="USER";};
  const r=await f.read();expect(r.status).toBe(403);expect(r.body).not.toHaveProperty("data");
});

test("audit date ordering compares instants rather than ISO string fractions",async()=>{
  const f=await fixture();
  expect((await f.read("?from=2026-12-01T08:00:00.001Z&to=2026-12-01T08:00:00Z")).status).toBe(400);
  expect((await f.read("?from=2026-12-01T08:00:00Z&to=2026-12-01T08:00:00.001Z")).status).toBe(200);
});


test('admin searches current actor names/usernames and resource titles/codes before pagination',async()=>{
 const f=await fixture();
 for(const query of ['?actor_query=Admin%20th%E1%BB%AD','?actor_query=admin','?resource_query=B%C3%A1o%20c%C3%A1o','?resource_query=bctt&resource_type=document']){
  const r=await f.read(query);expect(r.status).toBe(200);expect(r.body.meta.total).toBe(1);
  expect(r.body.data[0]).toMatchObject({actor_username:'admin',resource_name:'Báo cáo thực tập',resource_code:'BCTT'});
  expect(JSON.stringify(r.body)).not.toMatch(/must-not-leak|private-title|password_hash|metadata/);
 }
 expect((await f.read('?actor_query=unknown')).body.meta.total).toBe(0);
 expect((await f.read('?resource_query=.*')).body.data).toEqual([]);
});
test.each(['?actor_query=','?resource_query=','?actor_query='+ 'x'.repeat(121),'?resource_query[]=abc','?actor_query=admin&actor_query=user'])('rejects invalid name filters: %s',async query=>{
 const f=await fixture();expect((await f.read(query)).status).toBe(400);
});
test('name filters remain admin-only and repeated searches do not write audit entries',async()=>{
 const f=await fixture();expect((await f.read('?actor_query=admin',f.userToken)).status).toBe(403);
 expect((await request(f.app).get('/api/v1/audit-logs?resource_query=BCTT')).status).toBe(401);
 const before=f.audits.entries.length;const first=await f.read('?resource_query=BCTT');const again=await f.read('?resource_query=BCTT');
 expect(again.body).toEqual(first.body);expect(f.audits.entries).toHaveLength(before);
});
