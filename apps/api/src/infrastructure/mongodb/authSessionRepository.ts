import type { Collection, Db } from "mongodb";
import type { AuthSessionRepository } from "../../domain/auth/authSessions";

interface AuthSessionDocument { _id: string; expires_at: Date }

export class MongoAuthSessionRepository implements AuthSessionRepository {
  private readonly sessions: Collection<AuthSessionDocument>;

  constructor(db: Db) { this.sessions = db.collection<AuthSessionDocument>("auth_sessions"); }

  async ensureIndexes() {
    await this.sessions.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0, name: "auth_session_expiry" });
  }

  async create(id: string, expiresAt: Date) {
    await this.sessions.insertOne({ _id: id, expires_at: expiresAt });
  }

  async isActive(id: string, at: Date) {
    return Boolean(await this.sessions.findOne({ _id: id, expires_at: { $gt: at } }, { projection: { _id: 1 } }));
  }

  async extend(id: string, at: Date, expiresAt: Date) {
    const result = await this.sessions.updateOne({ _id: id, expires_at: { $gt: at } }, { $max: { expires_at: expiresAt } });
    return result.matchedCount === 1;
  }

  async revoke(id: string) { await this.sessions.deleteOne({ _id: id }); }
}
