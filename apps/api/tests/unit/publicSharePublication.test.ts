import { ObjectId, type Db } from "mongodb";
import type { DocumentRecord } from "../../src/domain/documents/types";
import { publicationFingerprint } from "../../src/domain/publicShares/publicationPolicy";
import { MongoPublicDocumentShareRepository } from "../../src/infrastructure/mongodb/publicDocumentShareRepository";

const document = { id:"64c000000000000000000001",title:"Nguồn",access_level:"RESTRICTED",department_id:"64b000000000000000000001",allowed_user_ids:["user-b","user-a"],allowed_department_ids:[],checksum_sha256:"safe-hash",updated_at:new Date("2026-12-06T00:00:00Z"),file_revision:0,content_revision:0 } as unknown as DocumentRecord;
test("publication approval is tied to canonical ACL, source versions and modification time",()=>{
  const key=publicationFingerprint(document);expect(key).toMatch(/^[a-f0-9]{64}$/);
  expect(publicationFingerprint({...document,allowed_user_ids:["user-a","user-b"]})).toBe(key);
  for(const patch of [{access_level:"PUBLIC"},{allowed_user_ids:[]},{allowed_department_ids:["dep"]},{checksum_sha256:"changed"},{file_revision:1},{content_revision:1},{updated_at:new Date(document.updated_at.getTime()+1)},{title:"Changed"}])expect(publicationFingerprint({...document,...patch} as DocumentRecord)).not.toBe(key);
});
test("Mongo publication approval is persisted server-side and update/revoke use the captured share ID",async()=>{
  const actor="64a000000000000000000001",shareId="64e000000000000000000001",at=new Date(),publication={policy_version:1 as const,approved_by:actor,approved_at:at,approver_token_version:3,document_fingerprint:publicationFingerprint(document)};
  const row={_id:new ObjectId(shareId),document_id:new ObjectId(document.id),token_hash:"private",short_code:"private",active:true,created_by:new ObjectId(actor),created_at:at,publication};
  const collection={insertOne:jest.fn().mockResolvedValue({}),findOneAndUpdate:jest.fn().mockResolvedValue(row),updateOne:jest.fn().mockResolvedValue({modifiedCount:1})};
  const repo=new MongoPublicDocumentShareRepository({collection:()=>collection} as unknown as Db);
  const created=await repo.createActive(document.id,"hash","code",actor,at,false,undefined,false,false,false,publication);
  expect(created?.publication).toEqual(publication);expect(collection.insertOne).toHaveBeenCalledWith(expect.objectContaining({publication}));
  await repo.updateActive(document.id,false,undefined,false,false,false,publication,shareId);
  expect(collection.findOneAndUpdate).toHaveBeenCalledWith({
    _id: new ObjectId(shareId), document_id: new ObjectId(document.id), active: true,
    $or: [{ expires_at: { $exists: false } }, { expires_at: { $type: "null" } }, { expires_at: { $gt: expect.any(Date) } }],
  }, expect.objectContaining({ $set: expect.objectContaining({ publication }) }), { returnDocument: "after" });
  await repo.revokeActive(document.id,actor,at,shareId);expect(collection.updateOne).toHaveBeenCalledWith({_id:new ObjectId(shareId),document_id:new ObjectId(document.id),active:true},expect.anything());
});
