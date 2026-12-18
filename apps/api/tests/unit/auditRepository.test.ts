import { Collection, ObjectId, type Document } from "mongodb";
import { MongoAuditRepository } from "../../src/infrastructure/mongodb/authRepositories";

function fixture(){
 const collection={aggregate:jest.fn((_pipeline: Document[], _options?: Document) => ({toArray:jest.fn().mockResolvedValue([{entries:[{_id:new ObjectId(),action:"DOCUMENT_UPLOADED",resource_type:"DOCUMENT",request_id:"r",outcome:"SUCCESS",created_at:new Date(),actor:[{display_name:"Admin",username:"admin"}],resource_document:[{title:"Báo cáo",document_code:"BC"}]}],count:[{total:1}]}])})),createIndexes:jest.fn().mockResolvedValue([])};
 return {collection,repo:new MongoAuditRepository(collection as unknown as Collection)};
}
test("audit listing projects safe fields and joins labels only after pagination without text filters",async()=>{
 const {collection,repo}=fixture();const actor="64a000000000000000000001",resource="64c000000000000000000001";
 const result=await repo.list({page:2,limit:20,action:"DOCUMENT_UPLOADED",actor_user_id:actor,resource_id:resource,outcome:"SUCCESS",resource_type:"document",from:"2026-12-01T00:00:00Z"});
 const pipeline=collection.aggregate.mock.calls[0]![0];
 expect(pipeline[0]!.$match).toMatchObject({actor_user_id:new ObjectId(actor),resource_id:new ObjectId(resource),resource_type:{$in:["document","DOCUMENT"]},created_at:{$gte:new Date("2026-12-01T00:00:00Z")}});
 expect(pipeline[1]!.$project).toEqual({_id:1,actor_user_id:1,action:1,resource_type:1,resource_id:1,request_id:1,outcome:1,created_at:1});
 const entries=pipeline[2]!.$facet.entries;
 expect(entries.slice(0,3)).toEqual([{$sort:{created_at:-1,_id:-1}},{$skip:20},{$limit:20}]);
 expect(entries[3].$lookup.pipeline).toEqual([{$project:{_id:0,display_name:1,username:1}}]);
 expect(entries[4].$lookup.pipeline[0]!.$match.deleted_at).toEqual({$exists:false});
 expect(result).toMatchObject({total:1,entries:[{resource_name:"Báo cáo",resource_code:"BC",actor_username:"admin"}]});
 expect(result.entries[0]).not.toHaveProperty("metadata");
 await repo.ensureIndexes();expect(collection.createIndexes).toHaveBeenCalled();
});
test("audit name search uses escaped literal terms before the shared count and pagination",async()=>{
 const {collection,repo}=fixture();await repo.list({page:1,limit:20,actor_query:"Admin.*",resource_query:"BC(1)"});
 const pipeline=collection.aggregate.mock.calls[0]![0];
 expect(pipeline[2]!.$lookup.from).toBe("users");
 expect(pipeline[5]!.$match.$and).toEqual([
 {$or:[{"actor.display_name":{$regex:"Admin\\.\\*",$options:"i"}},{"actor.username":{$regex:"Admin\\.\\*",$options:"i"}}]},
 {$or:["resource_document.title","resource_document.document_code","resource_user.display_name","resource_user.username"].map(field=>({[field]:{$regex:"BC\\(1\\)",$options:"i"}}))},
 ]);
 expect(pipeline[6]!.$facet.count).toEqual([{$count:"total"}]);
 expect(collection.aggregate.mock.calls[0]![1]).toEqual({maxTimeMS:10000});
});
