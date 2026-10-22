import { ObjectId, type Db } from "mongodb";
import { MongoMetricsRepository } from "../../src/infrastructure/mongodb/historyRepository";

const now = new Date("2026-10-22T12:00:00Z");

function fixture(readershipRows: unknown[] = []) {
  const collections = {
    documents: { aggregate: jest.fn(() => ({ toArray: async () => [{ _id: "READY", count: 5 }, { _id: "FAILED", count: 1 }] })) },
    users: { countDocuments: jest.fn(async () => 8) },
    chats: { countDocuments: jest.fn(async () => 12) },
    feedback: { aggregate: jest.fn(() => ({ toArray: async () => [{ _id: "HELPFUL", count: 3 }] })) },
    recently_opened_documents: { aggregate: jest.fn((_pipeline: unknown[]) => ({ toArray: async () => readershipRows })) },
  };
  const db = { collection: (name: keyof typeof collections) => collections[name] } as unknown as Db;
  return { repository: new MongoMetricsRepository(db), collections };
}

beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(now); });
afterEach(() => { jest.useRealTimers(); });

test.each([
  [7, "2026-10-15T12:00:00.000Z"],
  [365, "2025-10-22T12:00:00.000Z"],
] as const)("uses the requested %i-day rolling window", async (days, expectedStart) => {
  const { repository, collections } = fixture();
  const result = await repository.getMetrics(days);
  expect(result.document_readership.period_days).toBe(days);
  expect(collections.recently_opened_documents.aggregate.mock.calls[0]![0][0]).toEqual({ $match: { opened_at: { $gte: new Date(expectedStart), $lte: now } } });
});

test("keeps ordinary counts and returns an empty readership when no eligible opens exist", async () => {
  const { repository, collections } = fixture();
  const metrics = await repository.getMetrics();
  expect(metrics).toEqual({ documents_by_status: { PENDING: 0, PROCESSING: 0, READY: 5, FAILED: 1 }, total_users: 8, total_queries: 12, feedback: { helpful: 3, not_helpful: 0 }, document_readership: { period_days: 30, unique_readers: 0, documents_viewed: 0, popular_documents: [] } });
  expect(collections.documents.aggregate).toHaveBeenCalledWith(expect.arrayContaining([{ $match: { deleted_at: { $exists: false } } }]));
});

test("serializes ranking metadata without exposing reader identities or document content", async () => {
  const documentId = new ObjectId();
  const { repository } = fixture([{ summary: [{ unique_readers: 3, documents_viewed: 2 }], popular_documents: [{ _id: documentId, title: "Popular document", file_type: "PDF", viewer_count: 3, last_opened_at: now, readers: ["private-user-id"], content: "private-content", storage_key: "private-storage" }] }]);
  const result = await repository.getMetrics();
  expect(result.document_readership).toEqual({ period_days: 30, unique_readers: 3, documents_viewed: 2, popular_documents: [{ document_id: documentId.toHexString(), title: "Popular document", document_code: null, file_type: "PDF", viewer_count: 3, last_opened_at: now.toISOString() }] });
  expect(JSON.stringify(result)).not.toMatch(/private-user-id|private-content|private-storage/);
});

test("filters the rolling period and live READY documents before ranking and limiting", async () => {
  const { repository, collections } = fixture([{ summary: [], popular_documents: [] }]);
  await repository.getMetrics();
  const pipeline = collections.recently_opened_documents.aggregate.mock.calls[0]![0];
  expect(pipeline[0]).toEqual({ $match: { opened_at: { $gte: new Date("2026-09-22T12:00:00Z"), $lte: now } } });
  expect(pipeline[1]).toEqual({ $lookup: { from: "documents", localField: "document_id", foreignField: "_id", pipeline: [{ $match: { deleted_at: { $exists: false }, status: "READY" } }, { $project: { title: 1, document_code: 1, file_type: 1 } }], as: "document" } });
  expect(pipeline[2]).toEqual({ $unwind: "$document" });
  const facet = (pipeline[3] as { $facet: { popular_documents: Record<string, unknown>[]; summary: Record<string, unknown>[] } }).$facet;
  expect(facet.popular_documents[0]).toMatchObject({ $group: { _id: "$document_id", readers: { $addToSet: "$user_id" } } });
  expect(facet.popular_documents.slice(-2)).toEqual([{ $sort: { viewer_count: -1, last_opened_at: -1, _id: 1 } }, { $limit: 10 }]);
  expect(facet.summary[0]).toMatchObject({ $group: { readers: { $addToSet: "$user_id" }, documents: { $addToSet: "$document_id" } } });
});
