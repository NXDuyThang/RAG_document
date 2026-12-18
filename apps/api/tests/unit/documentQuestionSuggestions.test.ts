import type { DocumentRepository, DocumentRecord } from "../../src/domain/documents/types";
import type { UserRecord } from "../../src/domain/auth/types";
import { DocumentQuestionSuggestions } from "../../src/domain/rag/DocumentQuestionSuggestions";
import { InMemoryUsers } from "../helpers/inMemoryAuth";

const id="64c000000000000000000001", userId="64a000000000000000000001";
const content="Nhân viên có 12 ngày phép mỗi năm. Nộp hồ sơ trước 5 ngày làm việc. Trưởng phòng phê duyệt hồ sơ.";
const question="Nhân viên có bao nhiêu ngày phép mỗi năm?";
function fixture(options: Partial<{ttlMs:number;maxEntries:number;maxConcurrent:number;maxChars:number;samples:number}>={}) {
  const now=new Date();const user={id:userId,role:"USER",status:"ACTIVE",token_version:0,department_id:"dep"} as UserRecord;
  const doc={id,title:"Quy trình nghỉ phép",status:"READY",access_level:"PUBLIC",department_id:"dep",allowed_user_ids:[],allowed_department_ids:[],checksum_sha256:"synthetic-checksum",updated_at:now,chunk_count:9,file_revision:0,content_revision:0} as unknown as DocumentRecord;
  const documents=[doc,{...doc,id:"64c000000000000000000002",title:"Nguồn thứ hai"}];
  const findById=jest.fn(async (key:string)=>documents.find(d=>d.id===key)??null);
  const source={readDocumentChunks:jest.fn(async (documentId:string,_offset:number,_limit:number)=>[{document_id:documentId,content,key:"chunk",match_type:"CHUNK" as const,raw_score:1}])};
  const llm={complete:jest.fn(async (_input:import("../../src/infrastructure/ollama/LlmProvider").LlmRequest)=>JSON.stringify({questions:[{question,evidence:"12 ngày phép mỗi năm"}]}))};
  const service=new DocumentQuestionSuggestions({findById} as unknown as DocumentRepository,new InMemoryUsers([user]),source,llm,{model:"fixture-model",timeoutMs:5000,maxOutputTokens:1000,maxChars:1000,samples:3,ttlMs:10000,maxEntries:2,maxConcurrent:1,...options});
  return{user,doc,documents,findById,source,llm,service};
}
afterEach(()=>jest.restoreAllMocks());
test("generates grounded questions from sampled source chunks and returns only questions, not evidence",async()=>{
  const f=fixture(),r=await f.service.suggest(id,f.user);expect(r).toEqual({questions:[question],file_revision:0,content_revision:0,cached:false});
  expect(f.source.readDocumentChunks.mock.calls.map(c=>c[1])).toEqual([0,4,8]);
  expect(f.llm.complete.mock.calls[0]![0].userPrompt).not.toContain(userId);expect(JSON.stringify(r)).not.toContain("evidence");
  expect((await f.service.suggest(id,f.user)).cached).toBe(true);expect(f.llm.complete).toHaveBeenCalledTimes(1);
});
test.each(["missing","pending","deleted","restricted","other-department"])("rejects %s before reading chunks or invoking model",async state=>{
  const f=fixture();if(state==="pending")f.doc.status="PENDING";if(state==="deleted")f.doc.deleted_at=new Date();if(state==="restricted")f.doc.access_level="RESTRICTED";if(state==="other-department"){f.doc.access_level="DEPARTMENT";f.doc.department_id="other";}
  await expect(f.service.suggest(state==="missing"?"missing":id,f.user)).rejects.toMatchObject({statusCode:404});expect(f.source.readDocumentChunks).not.toHaveBeenCalled();expect(f.llm.complete).not.toHaveBeenCalled();
});
test("cache does not bypass current ACL, account status or token version",async()=>{
  const f=fixture();await f.service.suggest(id,f.user);f.doc.access_level="RESTRICTED";
  await expect(f.service.suggest(id,f.user)).rejects.toMatchObject({statusCode:404});f.doc.access_level="PUBLIC";
  f.user.status="LOCKED";await expect(f.service.suggest(id,f.user)).rejects.toMatchObject({statusCode:403});f.user.status="ACTIVE";
  await expect(f.service.suggest(id,{...f.user,token_version:99})).rejects.toMatchObject({statusCode:403});
});
test.each(["revision","file","title","timestamp"])("invalidates cached questions after %s changes",async field=>{
  const f=fixture();await f.service.suggest(id,f.user);
  if(field==="revision")f.doc.content_revision=1;if(field==="file")f.doc.file_revision=1;if(field==="title")f.doc.title="Đổi tên";if(field==="timestamp")f.doc.updated_at=new Date(f.doc.updated_at.getTime()+1);
  expect((await f.service.suggest(id,f.user)).cached).toBe(false);expect(f.llm.complete).toHaveBeenCalledTimes(2);
});
test("concurrent requests for same source share one model call; another source is bounded",async()=>{
  const f=fixture();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  f.llm.complete.mockImplementationOnce(async()=>{await gate;return JSON.stringify({questions:[{question,evidence:"12 ngày phép mỗi năm"}]});});
  const a=f.service.suggest(id,f.user),b=f.service.suggest(id,f.user);await new Promise(resolve=>setImmediate(resolve));
  expect(f.llm.complete).toHaveBeenCalledTimes(1);await expect(f.service.suggest(f.documents[1]!.id,f.user)).rejects.toMatchObject({statusCode:429});release();
  expect((await Promise.all([a,b])).map(r=>r.questions)).toEqual([[question],[question]]);
});
test.each(["not json",JSON.stringify({questions:[{question,evidence:"Không tồn tại trong nguồn"}]}),JSON.stringify({questions:[{question,evidence:"12 ngày phép mỗi năm",extra:"private"}]})])("invalid or ungrounded output is not cached: %s",async output=>{
  const f=fixture();f.llm.complete.mockResolvedValueOnce(output);await expect(f.service.suggest(id,f.user)).rejects.toMatchObject({statusCode:503});
  expect((await f.service.suggest(id,f.user)).questions).toEqual([question]);expect(f.llm.complete).toHaveBeenCalledTimes(2);
});
test("duplicates and internal labels are excluded; provider errors do not leak upstream text",async()=>{
  const f=fixture();f.llm.complete.mockResolvedValueOnce(JSON.stringify({questions:[{question,evidence:"12 ngày phép mỗi năm"},{question:question.toUpperCase(),evidence:"12 ngày phép mỗi năm"},{question:"Nguồn C1 có mấy ngày nghỉ?",evidence:"12 ngày phép mỗi năm"}]}));
  expect((await f.service.suggest(id,f.user)).questions).toEqual([question]);
  f.llm.complete.mockRejectedValueOnce(new Error("SECRET_UPSTREAM"));f.doc.content_revision=1;
  await expect(f.service.suggest(id,f.user)).rejects.not.toThrow("SECRET_UPSTREAM");
});
test("does not cache a response if source version or access changes during inference",async()=>{
  const f=fixture();const response=await f.llm.complete({systemPrompt:"",userPrompt:"",timeoutMs:1});f.llm.complete.mockClear();
  f.llm.complete.mockImplementationOnce(async()=>{f.doc.content_revision=1;return response;});await expect(f.service.suggest(id,f.user)).rejects.toMatchObject({statusCode:409});
  f.llm.complete.mockImplementationOnce(async()=>{f.doc.access_level="RESTRICTED";return response;});await expect(f.service.suggest(id,f.user)).rejects.toMatchObject({statusCode:404});
});
test("expires and evicts cache entries without keeping timers or reusing stale content",async()=>{
  let now=10000;jest.spyOn(Date,"now").mockImplementation(()=>now);const f=fixture({ttlMs:100,maxEntries:1});
  await f.service.suggest(id,f.user);now+=101;expect((await f.service.suggest(id,f.user)).cached).toBe(false);
  await f.service.suggest(f.documents[1]!.id,f.user);expect((await f.service.suggest(id,f.user)).cached).toBe(false);expect(f.llm.complete).toHaveBeenCalledTimes(4);
});
test("empty or foreign source chunks do not invoke model; oversized text stays within input budget",async()=>{
  const f=fixture();f.source.readDocumentChunks.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
  expect((await f.service.suggest(id,f.user)).questions).toEqual([]);expect(f.llm.complete).not.toHaveBeenCalled();
  const g=fixture({maxChars:100});g.source.readDocumentChunks.mockImplementation(async documentId=>[{document_id:documentId,content:content.repeat(50),key:"own",match_type:"CHUNK",raw_score:1},{document_id:"foreign",content:"SECRET_FOREIGN",key:"bad",match_type:"CHUNK",raw_score:1}]);
  await g.service.suggest(id,g.user);const prompt=JSON.parse(g.llm.complete.mock.calls[0]![0].userPrompt);expect(prompt.SOURCE.length).toBeLessThanOrEqual(100);expect(prompt.SOURCE).not.toContain("SECRET_FOREIGN");
});
test("shutdown aborts pending inference and prevents new generation",async()=>{
  const f=fixture();f.llm.complete.mockImplementationOnce(async input=>await new Promise((_resolve,reject)=>input.signal!.addEventListener("abort",()=>reject(new Error("aborted")),{once:true})));
  const promise=f.service.suggest(id,f.user);const check=expect(promise).rejects.toMatchObject({statusCode:503});await new Promise(resolve=>setImmediate(resolve));await f.service.close();await check;
  await expect(f.service.suggest(id,f.user)).rejects.toMatchObject({statusCode:503});
});
