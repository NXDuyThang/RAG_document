import { ObjectId, MongoServerError, type Db } from "mongodb";
import { MongoDocumentRepository } from "../../src/infrastructure/mongodb/documentRepository";
import { MongoProcessingRepository } from "../../src/infrastructure/mongodb/processingRepository";
import type { DocumentRecord } from "../../src/domain/documents/types";

function fixture() {
  const cursor = { sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), toArray: jest.fn(async () => []) };
  const collection = { find: jest.fn((..._args: unknown[]) => cursor), countDocuments: jest.fn(async (..._args: unknown[]) => 0), findOneAndUpdate: jest.fn(async (..._args: unknown[]) => null) };
  const db = { collection: () => collection } as unknown as Db;
  return { repository: new MongoDocumentRepository(db), processing: new MongoProcessingRepository(db), collection, cursor };
}
test("catalog status filters cannot overwrite READY/ACL restrictions", async () => {
  const { repository, collection } = fixture();
  const acl = { status: "READY", allowed_user_ids: new ObjectId() };
  await repository.list({ page: 1, limit: 20, status: "PENDING_REVIEW" }, acl);
  expect(collection.find.mock.calls[0]?.[0]).toEqual({
    $and: [acl], deleted_at: { $exists: false },
    status: { $eq: "PENDING_REVIEW", $nin: ["PENDING_REVIEW", "REJECTED", "WITHDRAWN"] },
  });
});

test("internal sharing searches literal partial codes and Vietnamese titles within the same ACL and count", async () => {
  const { repository, collection, cursor } = fixture();
  const acl = { status: "READY", $or: [{ access_level: "PUBLIC" }, { allowed_user_ids: new ObjectId() }] };
  const filter = { page: 2, limit: 5, status: "READY", search_by: "title_or_code" } as const;
  await repository.list({ ...filter, query: "dE nGhI [2]" }, acl);
  const query = collection.find.mock.calls[0]?.[0] as {
    $and: unknown[]; status: { $eq: string; $nin: string[] }; deleted_at: unknown; $or: [
      { title: { $regex: string; $options: string } }, { document_code: { $regex: string; $options: string } },
    ];
  };
  expect(query).toMatchObject({ $and: [acl], status: { $eq: "READY", $nin: ["PENDING_REVIEW", "REJECTED", "WITHDRAWN"] }, deleted_at: { $exists: false } });
  const title = query.$or[0].title;
  const titlePattern = new RegExp(title.$regex, title.$options + "u");
  expect(titlePattern.test("Xử lý ĐỀ NGHỊ [2] mới")).toBe(true);
  expect(titlePattern.test("Xử lý Đề nghị [2] mới".normalize("NFD"))).toBe(true);
  expect(titlePattern.test("Đề nghị 2")).toBe(false);
  expect(collection.countDocuments).toHaveBeenCalledWith(query);
  expect(cursor.skip).toHaveBeenCalledWith(5);

  await repository.list({ ...filter, query: "a-02" }, acl);
  expect(collection.find).toHaveBeenLastCalledWith(expect.objectContaining({
    $or: [expect.any(Object), { document_code: { $regex: "a-02", $options: "i" } }],
  }));
  await repository.list({ page: 1, limit: 5, query: "a-02" }, acl);
  expect(collection.find).toHaveBeenLastCalledWith({
    $and: [acl], deleted_at: { $exists: false }, title: { $regex: "a-02", $options: "i" },
    status: { $nin: ["PENDING_REVIEW", "REJECTED", "WITHDRAWN"] },
  });
});
test("member submission listing filters owner and approved current ACL before pagination/count", async () => {
  const { repository, collection, cursor } = fixture();
  const owner = new ObjectId().toHexString(), acl = { status: "READY", access_level: "PUBLIC" };
  await repository.listSubmissions(owner, 2, 20, acl);
  expect(collection.find).toHaveBeenCalledWith(expect.objectContaining({ created_by: new ObjectId(owner), submitted_at: { $exists: true }, deleted_at: { $exists: false }, $or: [{ review_decision: { $ne: "APPROVED" } }, acl] }));
  expect(collection.countDocuments).toHaveBeenCalledWith(collection.find.mock.calls[0]?.[0]);
  expect(cursor.skip).toHaveBeenCalledWith(20);
});
test("submission compare-and-swap guards status, actor, snapshot, marker and deletion", async () => {
  const { repository, collection } = fixture();
  const previous = { id: new ObjectId().toHexString(), created_by: new ObjectId().toHexString(), updated_at: new Date(), status: "PENDING_REVIEW" } as DocumentRecord;
  expect(await repository.updateSubmission(previous, { status: "PENDING" })).toBeNull();
  expect(collection.findOneAndUpdate).toHaveBeenCalledWith({ _id: new ObjectId(previous.id), created_by: new ObjectId(previous.created_by), submitted_at: { $exists: true }, status: "PENDING_REVIEW", updated_at: previous.updated_at, deleted_at: { $exists: false } }, { $set: { status: "PENDING" } }, { returnDocument: "after" });
});
test("a duplicated edited submission code becomes a safe conflict", async () => {
  const { repository, collection } = fixture();
  collection.findOneAndUpdate.mockRejectedValueOnce(new MongoServerError({ code: 11000, message: "PRIVATE_DB" }) as never);
  await expect(repository.updateSubmission({ id: new ObjectId().toHexString(), created_by: new ObjectId().toHexString(), updated_at: new Date(), status: "PENDING_REVIEW" } as DocumentRecord, { title: "Safe" })).rejects.toMatchObject({ statusCode: 409 });
});

test("rejected resubmission CAS guards the rejected snapshot and unsets active review fields atomically", async()=>{
  const {repository,collection}=fixture();
  const previous={id:new ObjectId().toHexString(),created_by:new ObjectId().toHexString(),status:"REJECTED",updated_at:new Date()} as DocumentRecord;
  await repository.updateSubmission(previous,{status:"PENDING_REVIEW",review_reason:undefined,review_decision:undefined});
  expect(collection.findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({status:"REJECTED",updated_at:previous.updated_at,created_by:new ObjectId(previous.created_by)}),{$set:{status:"PENDING_REVIEW"},$unset:{review_reason:"",review_decision:""}},{returnDocument:"after"});
});
test("processing claims use PENDING only, never the review/rejected/withdrawn states", async () => {
  const { processing, collection } = fixture();
  await processing.claim(new ObjectId().toHexString(), "worker", new Date());
  expect(collection.findOneAndUpdate.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ status: "PENDING", deleted_at: { $exists: false } }));
});
