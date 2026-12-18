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
