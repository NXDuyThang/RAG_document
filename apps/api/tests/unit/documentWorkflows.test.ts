import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LocalStorageProvider } from "../../src/infrastructure/storage/LocalStorageProvider";
import { MongoServerError, ObjectId, type Db } from "mongodb";
import { MongoDocumentWorkflows } from "../../src/infrastructure/mongodb/documentWorkflows";
import { notificationPipeline } from "../../src/infrastructure/mongodb/notificationRepository";
import { compareText } from "../../src/domain/documents/versionComparison";
import type { UserRecord } from "../../src/domain/auth/types";

const id = new ObjectId().toHexString(), actor = { id, status:"ACTIVE", role:"USER" } as UserRecord;
function fixture() {
  const findOne=jest.fn(), updateOne=jest.fn(), updateMany=jest.fn(), aggregate=jest.fn();
  const db={collection:()=>({findOne,updateOne,updateMany,aggregate})} as unknown as Db;
  return {findOne,updateOne,updateMany,aggregate,store:new MongoDocumentWorkflows(db)};
}
test("trash keeps all file references and never schedules cleanup",async()=>{
  const f=fixture(); f.updateOne.mockResolvedValue({matchedCount:1});
  await f.store.move(id,actor,false);
  expect(f.updateOne.mock.calls[0]![1].$set.in_trash).toBe(true);
  expect(f.updateOne.mock.calls[0]![1].$unset).toEqual({_active:""});
  expect(f.updateMany.mock.calls[0]![1].$set.active).toBe(false);
});
test("restore refuses old deletions and handles new conflicting files",async()=>{
  const f=fixture();
  await expect(f.store.move(id,actor,true)).rejects.toThrow("Không tìm thấy");
  expect(f.updateOne).not.toHaveBeenCalled();
  f.findOne.mockResolvedValue({deleted_at:new Date()});
  f.updateOne.mockRejectedValue(new MongoServerError({code:11000,message:"duplicate"}));
  await expect(f.store.move(id,actor,true)).rejects.toThrow("trùng");
  expect(f.updateOne.mock.calls[0]![0]).toMatchObject({in_trash:true,cleanup_pending:{$ne:true}});
});
test("follow checks access and only records baseline on the first subscription",async()=>{
  const f=fixture();
  await expect(f.store.follow(id,actor,true)).rejects.toThrow("Không tìm thấy");
  expect(f.updateOne).not.toHaveBeenCalled();
  const updated_at=new Date();
  f.findOne.mockResolvedValue({updated_at});
  await f.store.follow(id,actor,true);
  expect(f.updateOne.mock.calls[0]![1]).toEqual({$setOnInsert:{baseline:updated_at}});
  const union=notificationPipeline(actor).find(x=>x.$unionWith)!.$unionWith.pipeline;
  expect(union[0].$match.user_id).toEqual(new ObjectId(id));
  expect(union[1].$lookup.pipeline[0].$match).toMatchObject({status:"READY",deleted_at:{$exists:false},$or:expect.any(Array)});
});
test("feedback review is limited to unexpired negative ratings and returns no comments",async()=>{
  const f=fixture(), now=new Date();
  f.aggregate.mockReturnValue({toArray:async()=>[{groups:[{_id:"OTHER",count:1}],rows:[{_id:new ObjectId(id),reason:"OTHER",comment:"private",reviewed:false,updated_at:now}]}]});
  const result=await f.store.feedback(1);
  expect(result.counts.OTHER).toBe(1);
  expect(result.items[0]).not.toHaveProperty("comment");
  f.updateOne.mockResolvedValue({matchedCount:1});
  await f.store.review(id,actor,now.toISOString(),true);
  expect(f.updateOne.mock.calls[0]![0]).toMatchObject({rating:"NOT_HELPFUL",expires_at:{$gt:expect.any(Date)},updated_at:now});
});
test("comparison handles repeated and moved lines, empty scans and bounded previews",()=>{
  expect(compareText("A\nA\nB","A\nB")?.removed.count).toBe(1);
  expect(compareText("A\nB","B\nA")?.added.count).toBe(1);
  expect(compareText(" ","A")).toBeNull();
  const changes=compareText("A","B\n".repeat(150))!;
  expect(changes.added.items).toHaveLength(100);
  expect(changes.added.count).toBe(150);
});

test("permanent deletion uses only the QA file and its own versions and audio; failed cleanup is retryable", async () => {
  const deleted_at = new Date(), admin = {...actor, role:"ADMIN" as const};
  const record = {storage_key:"qa-current", file_versions:[{storage_key:"qa-old"}]};
  const audio = {status:"READY", created_by:new ObjectId(), document_id:new ObjectId(id), sections:[{storage_key:"qa-voice"}],
    retained_versions:[{sections:[{storage_key:"qa-prev-voice"}]}], cleanup_keys:["qa-orphan"]};
  const calls:string[]=[];
  const claim = jest.fn().mockResolvedValue(record);
  const updateOne = jest.fn();
  const db = {collection:(name:string)=>({
    findOne:async()=> name==="document_audio" ? audio : record,
    findOneAndUpdate:claim, updateOne,
    deleteMany:async(filter:unknown)=>{expect(JSON.stringify(filter)).toContain(id);calls.push(name);},
    deleteOne:async(filter:unknown)=>{expect(JSON.stringify(filter)).toContain(id);calls.push(name);return {deletedCount:1};}
  })} as unknown as Db;
  const storage = {delete:jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)};
  const store = new MongoDocumentWorkflows(db,storage);
  await expect(store.purge(id,actor,deleted_at)).rejects.toThrow();
  expect(claim).not.toHaveBeenCalled();
  await expect(store.purge(id,admin,deleted_at)).rejects.toThrow("offline");
  expect(calls).toEqual([]);
  expect(updateOne).toHaveBeenCalledWith(expect.objectContaining({deleted_at}),{$unset:{purge_until:""}});
  await store.purge(id,admin,deleted_at);
  expect(claim.mock.calls[0]![0]).toMatchObject({in_trash:true,deleted_at,status:{$in:["READY","FAILED"]}});
  expect(storage.delete.mock.calls.slice(1).map(c=>c[0])).toEqual(["qa-current","qa-old","qa-voice","qa-prev-voice","qa-orphan"]);
  expect(calls).toEqual(expect.arrayContaining(["document_chunks","document_contents","document_relations","document_audio","document_follows","document_public_shares","document_bookmarks"]));
  expect(calls.at(-1)).toBe("documents");
  claim.mockResolvedValueOnce(null);
  storage.delete.mockClear();
  await expect(store.purge(id,admin,deleted_at)).rejects.toThrow("đang xử lý");
  expect(storage.delete).not.toHaveBeenCalled();
});

test("trash cleanup removes only the disposable QA file on disk and rejects an active audio job", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "hub-trash-qa-"));
  const storage = new LocalStorageProvider(dir);
  const sample = { originalName: "qa.txt", mimeType:"text/plain", content:Buffer.from("QA only") };
  const admin = {...actor,role:"ADMIN" as const};
  try {
    const target = await storage.save(sample);
    const other = await storage.save(sample);
    let active = true;
    const claim = jest.fn(async()=>({storage_key:target}));
    const db = {collection:(name:string)=>({
      findOne:async()=>name==="document_audio" && active ? {
        created_by:new ObjectId(),document_id:new ObjectId(id),status:"PROCESSING",lease_expires_at:new Date(Date.now()+60_000)
      } : null,
      findOneAndUpdate:claim,deleteOne:async()=>({deletedCount:1}),deleteMany:async()=>({deletedCount:0})
    })} as unknown as Db;
    const store = new MongoDocumentWorkflows(db,storage);
    await expect(store.purge(id,admin,new Date())).rejects.toThrow("âm thanh");
    expect(claim).not.toHaveBeenCalled();
    expect(await storage.read(target)).toEqual(sample.content);
    active = false;
    await store.purge(id,admin,new Date());
    await expect(storage.read(target)).rejects.toMatchObject({code:"ENOENT"});
    expect(await storage.read(other)).toEqual(sample.content);
  } finally { await fs.rm(dir, {recursive:true,force:true}); }
});
