import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../../src/config/env";
import { createOllamaProviders } from "../../src/infrastructure/ollama/createOllamaProviders";
import { createGenerationProvider } from "../../src/infrastructure/openai/createGenerationProvider";
import { DocumentQuestionSuggestions } from "../../src/domain/rag/DocumentQuestionSuggestions";
import type { DocumentRepository, DocumentRecord } from "../../src/domain/documents/types";
import type { UserRecord } from "../../src/domain/auth/types";
import { InMemoryUsers } from "../helpers/inMemoryAuth";

test("real configured model suggests grounded questions from an invented document and reuses the result",async()=>{
  const generation=createGenerationProvider(env,createOllamaProviders(env).llm),now=new Date();
  const actor={id:"64a000000000000000000001",role:"USER",status:"ACTIVE",token_version:0} as UserRecord;
  const doc={id:"64c000000000000000000001",title:"Quy trình nghỉ phép",status:"READY",access_level:"PUBLIC",department_id:"dep",allowed_user_ids:[],allowed_department_ids:[],checksum_sha256:"synthetic-only",chunk_count:3,updated_at:now} as unknown as DocumentRecord;
  const blocks=["Nhân viên có 12 ngày phép mỗi năm. Người làm chưa đủ một năm được tính phép theo số tháng làm việc.","Hồ sơ phải nộp trước 5 ngày làm việc qua cổng thông tin nội bộ cho phòng Hành chính. Khi nghỉ đột xuất phải gọi cho trưởng phòng trước ca làm.","Trưởng phòng phê duyệt đơn nghỉ phép trong 2 ngày làm việc. Nhân viên phải bàn giao công việc trước khi nghỉ. Không có quy định về mức lương trong tài liệu này."];
  let calls=0;const llm={complete:async(input:Parameters<typeof generation.llm.complete>[0])=>{calls++;return generation.llm.complete(input);}};
  const service=new DocumentQuestionSuggestions({findById:async (id: string)=>id===doc.id?doc:null} as unknown as DocumentRepository,new InMemoryUsers([actor]),{readDocumentChunks:async(document_id,offset)=>[{document_id,key:String(offset),match_type:"CHUNK",content:blocks[offset]!,raw_score:1}]},llm,{model:generation.model,timeoutMs:generation.timeoutMs,maxOutputTokens:generation.maxOutputTokens,maxChars:env.RAG_MAX_CONTEXT_TOKENS*4,samples:env.RAG_TOP_K,ttlMs:env.DOCUMENT_QUESTIONS_CACHE_TTL_MS,maxEntries:env.DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES,maxConcurrent:env.DOCUMENT_QUESTIONS_MAX_CONCURRENT});
  const started=Date.now();
  try {
    const result=await service.suggest(doc.id,actor),cached=await service.suggest(doc.id,actor);
    expect(result.questions.length).toBeGreaterThan(0);expect(result.questions.length).toBeLessThanOrEqual(5);expect(cached.questions).toEqual(result.questions);expect(cached.cached).toBe(true);expect(calls).toBe(1);
    const directory=path.resolve(__dirname,"../../../../tmp/rag-evaluation");await fs.mkdir(directory,{recursive:true});
    await fs.writeFile(path.join(directory,"document-questions-live.json"),JSON.stringify({provider:generation.provider,model:generation.model,duration_ms:Date.now()-started,calls,...result,cache_reused:cached.cached,limitation:"Invented source only; lexical evidence validation is not a proof of semantic answerability or full document coverage."},null,2));
  }finally{await service.close();}
});
