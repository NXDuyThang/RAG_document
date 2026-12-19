import type { Db } from "mongodb";
import { MongoAuthSessionRepository } from "../../src/infrastructure/mongodb/authSessionRepository";

test("MongoDB checks expiry atomically and extends a live session without reviving a removed one", async () => {
  const collection = {
    createIndex: jest.fn(), insertOne: jest.fn(), findOne: jest.fn().mockResolvedValue(null),
    updateOne: jest.fn().mockResolvedValueOnce({ matchedCount: 1 }).mockResolvedValueOnce({ matchedCount: 0 }), deleteOne: jest.fn(),
  };
  const repository = new MongoAuthSessionRepository({ collection: () => collection } as unknown as Db);
  const now = new Date(1000);
  const expiry = new Date(5000);
  await repository.ensureIndexes();
  expect(collection.createIndex).toHaveBeenCalledWith({ expires_at: 1 }, { expireAfterSeconds: 0, name: "auth_session_expiry" });
  await repository.create("session", expiry);
  expect(collection.insertOne).toHaveBeenCalledWith({ _id: "session", expires_at: expiry });
  expect(await repository.isActive("session", now)).toBe(false);
  expect(await repository.extend("session", now, expiry)).toBe(true);
  expect(collection.updateOne).toHaveBeenCalledWith({ _id: "session", expires_at: { $gt: now } }, { $max: { expires_at: expiry } });
  await repository.revoke("session");
  expect(collection.deleteOne).toHaveBeenCalledWith({ _id: "session" });
  expect(await repository.extend("session", now, expiry)).toBe(false);
});
