import { BSON, ObjectId } from "mongodb";
import type { UserRecord } from "../../src/domain/auth/types";
import { DocumentAccessService } from "../../src/domain/access/DocumentAccessService";
import { buildMongoReadableDocumentFilter, buildMongoReadableRelationTargetFilter } from "../../src/infrastructure/mongodb/documentAccessFilters";
import { DocumentService } from "../../src/domain/documents/DocumentService";

const now = new Date();
const user: UserRecord = { id: "64a000000000000000000002", username: "user", password_hash: "unused", display_name: "User", role: "USER", department_id: "64b000000000000000000001", status: "ACTIVE", token_version: 0, created_at: now, updated_at: now };

describe("production MongoDB document access filters", () => {
  it("uses BSON ObjectIds in the filter shared by retrieval and count queries", () => {
    const filter = buildMongoReadableDocumentFilter(new DocumentAccessService(), user);
    expect(() => BSON.serialize(filter)).not.toThrow();
    const clauses = filter.$or as Array<Record<string, unknown>>;
    expect(clauses[1]?.department_id).toBeInstanceOf(ObjectId);
    expect(clauses[2]?.allowed_department_ids).toBeInstanceOf(ObjectId);
    expect(clauses[3]?.allowed_user_ids).toBeInstanceOf(ObjectId);
    expect(filter).toEqual(expect.objectContaining({ status: "READY", deleted_at: { $exists: false } }));
  });

  it("combines allowed relation targets with the same readable-document filter", () => {
    const filter = buildMongoReadableRelationTargetFilter(new DocumentAccessService(), user, ["64c000000000000000000001"]);
    expect(() => BSON.serialize(filter)).not.toThrow();
    const conjunction = filter.$and as Array<Record<string, unknown>>;
    expect((conjunction[0]?._id as { $in: unknown[] }).$in[0]).toBeInstanceOf(ObjectId);
    expect(conjunction[1]).toEqual(buildMongoReadableDocumentFilter(new DocumentAccessService(), user));
  });

  it("passes the BSON ACL filter through the document list production path", async () => {
    const repository = { list: jest.fn(async (_filter: unknown, _accessFilter: Record<string, unknown>) => ({ documents: [], total: 0 })) };
    const access = new DocumentAccessService();
    const service = new DocumentService(repository as never, {} as never, {} as never, {} as never, access, 1000, undefined, undefined, undefined, (actor, context) => buildMongoReadableDocumentFilter(access, actor, context));
    await service.list({ page: 1, limit: 20 }, user);
    const filter = repository.list.mock.calls[0]?.[1] as Record<string, unknown>;
    const clauses = filter.$or as Array<Record<string, unknown>>;
    expect(clauses[1]?.department_id).toBeInstanceOf(ObjectId);
    expect(clauses[2]?.allowed_department_ids).toBeInstanceOf(ObjectId);
    expect(clauses[3]?.allowed_user_ids).toBeInstanceOf(ObjectId);
  });
});
