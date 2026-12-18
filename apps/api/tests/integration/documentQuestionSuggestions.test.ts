import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../../src/app";
import type { UserRecord } from "../../src/domain/auth/types";
import type { DocumentRecord } from "../../src/domain/documents/types";
import type { SearchRepository } from "../../src/domain/search/types";
import { VersionDocuments } from "../helpers/documentVersionFixture";
import { InMemoryAudits, InMemoryDepartments, InMemoryUsers } from "../helpers/inMemoryAuth";
import { InMemoryMasterData } from "../helpers/inMemoryMasterData";

async function fixture(limit=100) {
  const now=new Date(),password_hash=await bcrypt.hash("TestPass123!",4),id="64c000000000000000000001";
  const user={id:"64a000000000000000000001",username:"user",display_name:"PRIVATE_ACTOR_NAME",role:"USER",status:"ACTIVE",token_version:0,password_hash,created_at:now,updated_at:now} as UserRecord;
  const other={...user,id:"64a000000000000000000002",username:"other"},admin={...user,id:"64a000000000000000000003",username:"admin",role:"ADMIN"} as UserRecord;
  const users=new InMemoryUsers([user,other,admin]),documents=new VersionDocuments();
  const doc={id,title:"Quy trình nghỉ phép",status:"READY",access_level:"RESTRICTED",allowed_user_ids:[user.id],allowed_department_ids:[],department_id:"64b000000000000000000001",category_id:"64d000000000000000000001",checksum_sha256:"synthetic",chunk_count:1,updated_at:now,created_at:now} as unknown as DocumentRecord;documents.records.push(doc);
  const read=jest.fn(async(document_id:string)=>[{key:"chunk",match_type:"CHUNK",document_id,content:"Nhân viên có 12 ngày phép mỗi năm. Nộp hồ sơ trước 5 ngày làm việc.",raw_score:1}]);
  const search={ensureIndexes:async()=>{},findAuthorizedDocuments:async()=>[],keywordCandidates:async()=>[],vectorCandidates:async()=>[],countIdentifierOccurrences:async()=>0,readDocumentChunks:read} as unknown as SearchRepository;
  const llm={complete:jest.fn(async(_input:import("../../src/infrastructure/ollama/LlmProvider").LlmRequest)=>JSON.stringify({questions:[{question:"Nhân viên có bao nhiêu ngày phép mỗi năm?",evidence:"12 ngày phép mỗi năm"}]}))};
  const app=createApp({users,departments:new InMemoryDepartments([]),audits:new InMemoryAudits(),masterData:new InMemoryMasterData(),documents,searchRepository:search,ragLlmProvider:llm,ragLimit:limit,bcryptRounds:4});
  const login=async(username:string)=>(await request(app).post("/api/v1/auth/login").send({username,password:"TestPass123!"})).body.data.access_token as string;
  const token=await login("user"),otherToken=await login("other"),adminToken=await login("admin");
  const ask=(key=id,jwt:string|null=token,body:object={})=>{const req=request(app).post(`/api/v1/documents/${key}/question-suggestions`);if(jwt)req.set("authorization",`Bearer ${jwt}`);return req.send(body);};
  return{app,doc,user,users,documents,llm,read,ask,token,otherToken,adminToken};
}
test("authorized member and admin get document-grounded suggestions; repeated requests reuse cache without chat writes",async()=>{
  const f=await fixture(),r=await f.ask();expect(r.status).toBe(200);expect(r.headers["cache-control"]).toBe("private, no-store");
  expect(r.body.data).toMatchObject({questions:["Nhân viên có bao nhiêu ngày phép mỗi năm?"],file_revision:0,content_revision:0,cached:false});
  expect((await f.ask(f.doc.id,f.adminToken)).body.data.cached).toBe(true);expect(f.llm.complete).toHaveBeenCalledTimes(1);
  expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toContain("PRIVATE_ACTOR_NAME");expect(JSON.stringify(r.body)).not.toMatch(/evidence|checksum|actor_user_id/);
});
test("unauthenticated, unauthorized, missing or unready sources never reach model or cache",async()=>{
  const f=await fixture();expect((await f.ask(f.doc.id,null)).status).toBe(401);expect((await f.ask(f.doc.id,f.otherToken)).status).toBe(404);
  expect((await f.ask("64c000000000000000000099")).status).toBe(404);f.doc.status="PENDING";expect((await f.ask()).status).toBe(404);expect(f.read).not.toHaveBeenCalled();expect(f.llm.complete).not.toHaveBeenCalled();
});
test("strict ID, query and body validation rejects caller-provided context, prompts or source overrides",async()=>{
  const f=await fixture();expect((await f.ask("bad")).status).toBe(400);expect((await f.ask(f.doc.id,f.token,{context:"secret override"})).status).toBe(400);
  expect((await request(f.app).post(`/api/v1/documents/${f.doc.id}/question-suggestions?force=true`).set("authorization",`Bearer ${f.token}`).send({})).status).toBe(400);expect(f.llm.complete).not.toHaveBeenCalled();
});
test("source version changes invalidate cache and loss of document permission blocks cached results",async()=>{
  const f=await fixture();await f.ask();f.doc.content_revision=1;expect((await f.ask()).body.data.cached).toBe(false);expect(f.llm.complete).toHaveBeenCalledTimes(2);
  f.doc.allowed_user_ids=[];expect((await f.ask()).status).toBe(404);
});
test("permissions revoked during inference suppress all generated suggestions",async()=>{
  const f=await fixture();f.llm.complete.mockImplementationOnce(async()=>{f.doc.allowed_user_ids=[];return JSON.stringify({questions:[{question:"Nhân viên có bao nhiêu ngày phép mỗi năm?",evidence:"12 ngày phép mỗi năm"}]});});
  const r=await f.ask();expect(r.status).toBe(404);expect(r.body).not.toHaveProperty("data");
});
test("provider errors are safe and do not block asking questions normally; generation route has per-account rate limit",async()=>{
  const f=await fixture();f.llm.complete.mockRejectedValueOnce(new Error("SECRET_PROVIDER_BODY"));const r=await f.ask();expect(r.status).toBe(503);expect(JSON.stringify(r.body)).not.toContain("SECRET_PROVIDER_BODY");expect((await f.ask()).status).toBe(200);
  const g=await fixture(1);expect((await g.ask()).status).toBe(200);expect((await g.ask()).status).toBe(429);expect(g.llm.complete).toHaveBeenCalledTimes(1);
});
