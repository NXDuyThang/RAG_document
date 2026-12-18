import fs from "node:fs/promises";
import path from "node:path";
import request from "supertest";
import { env } from "../../src/config/env";
import { createOllamaProviders } from "../../src/infrastructure/ollama/createOllamaProviders";
import { createGenerationProvider } from "../../src/infrastructure/openai/createGenerationProvider";
import { createPlannerProvider } from "../../src/infrastructure/openai/createPlannerProvider";
import { ragFixture } from "../helpers/ragFixture";
import { liveCases } from "../datasets/rag-live.v1";

const rows: Record<string, unknown>[] = [];
const ollama = createOllamaProviders(env).llm;
const generation = createGenerationProvider(env, ollama), planner = createPlannerProvider(env, ollama);
const normalize = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/gu, "").replace(/đ/gu,"d").toLowerCase();
describe("60 real-model RAG acceptance scenarios on invented documents", () => {
  let log: jest.SpyInstance, error: jest.SpyInstance;
  beforeAll(() => { log=jest.spyOn(console,"log").mockImplementation(()=>undefined); error=jest.spyOn(console,"error").mockImplementation(()=>undefined); });
  afterAll(async () => {
    log.mockRestore(); error.mockRestore();
    const dir=path.resolve(__dirname,"../../../../tmp/rag-evaluation"); await fs.mkdir(dir,{recursive:true});
    const times=rows.map(r=>Number(r.duration_ms)).sort((a,b)=>a-b);
    const report={kind:"live-model-synthetic-repository",evaluated_at:new Date().toISOString(),generation:{provider:generation.provider,model:generation.model},planner:{provider:planner.provider,model:planner.model},total:rows.length,passed:rows.filter(r=>r.passed).length,p50_ms:times[Math.floor(times.length*.5)],p95_ms:times[Math.min(times.length-1,Math.floor(times.length*.95))],limitation:"Real planner and generation through HTTP RAG endpoint. Invented documents; in-memory ACL/history and fixture keyword/vector candidates, synthetic query embeddings. Does not measure Atlas ranking, real-file extraction, concurrent load or human-rated completeness. Rule-based checks are acceptance signals, not an accuracy percentage.",results:rows};
    await fs.writeFile(path.join(dir,"real-model-60.json"),JSON.stringify(report,null,2));
  });
  test.each(liveCases)("$id / $group: $question", async row => {
    const started=Date.now(); let calls=0;
    const observe=(provider:typeof generation.llm)=>({complete:async(input:Parameters<typeof provider.complete>[0])=>{calls++;return provider.complete(input);}});
    const f=await ragFixture(100,true,true,{...planner,llm:observe(planner.llm)},{...generation,llm:observe(generation.llm)});
    const [a,b]=f.repository.documents; a!.title="Quy trình nghỉ phép";a!.document_code="NP01"; b!.title="Quy định công tác";b!.document_code="CT02";
    f.repository.chunks[0]!.content="Quy trình nghỉ phép NP01. Nhân viên có 12 ngày phép mỗi năm. Hồ sơ phải nộp trước 5 ngày làm việc qua cổng thông tin nội bộ cho phòng Hành chính. Trưởng phòng phê duyệt đơn. Không có quy định về mức lương trong tài liệu này.";
    f.repository.chunks[1]!.content="Quy định công tác CT02. Nhân viên phải xin duyệt trước 3 ngày làm việc. Giám đốc phê duyệt công tác. Chi phí lưu trú tối đa 800000 đồng mỗi đêm. Nộp chứng từ thanh toán trong 7 ngày sau khi về.";
    f.embeddings.embedBatch.mockImplementation(async()=>[Array(env.EMBEDDING_DIMENSIONS).fill(.01) as number[]]);
    const token=row.actor==="usera"?f.userAToken:f.userBToken;
    const ids=row.scope==="A"?[a!.id]:row.scope==="B"?[b!.id]:row.scope==="AB"?[a!.id,b!.id]:undefined;
    const ask=(question:string)=>{const r=request(f.app).post("/api/v1/rag/query");if(row.actor!=="none")r.set("authorization",`Bearer ${token}`);return r.send({question,session_id:row.id,...(ids?{filters:{document_ids:ids}}:{})});};
    let response; const failures:string[]=[];
    try {
      for(const question of row.history??[]){const previous=await ask(question);if(previous.status!==200||previous.body.data?.status!=="COMPLETED")failures.push("history_failed");}
      response=await ask(row.question);const data=response.body.data;
      const status=response.status===200?data?.status:`HTTP_${response.status}`;
      if(!row.status.includes(status))failures.push("unexpected_status");
      const sourceIds=[...new Set((data?.citations??[]).map((c:{document_id:string})=>c.document_id))].sort();
      const expected=(row.sources??[]).map(s=>s==="A"?a!.id:b!.id).sort();
      if(JSON.stringify(sourceIds)!==JSON.stringify(expected))failures.push("wrong_sources");
      if(row.fact&&!new RegExp(row.fact,"u").test(normalize(data?.answer??"")))failures.push("missing_expected_fact");
      if(row.table&&!/\|.+\|/u.test(data?.answer??""))failures.push("missing_table");
      if(/\bC\d+\b/u.test(data?.answer??""))failures.push("internal_source_label");
      rows.push({id:row.id,group:row.group,question:row.question,status,http:response.status,passed:!failures.length,failures,model_calls:calls,duration_ms:Date.now()-started,answer:data?.answer??null,sources:sourceIds});
    } catch { failures.push("request_error");rows.push({id:row.id,group:row.group,passed:false,failures,model_calls:calls,duration_ms:Date.now()-started}); }
    expect(failures).toEqual([]);
  });
});
