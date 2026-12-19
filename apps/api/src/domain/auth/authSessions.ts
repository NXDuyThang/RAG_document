export interface AuthSessionRepository {
  create(id: string, expiresAt: Date): Promise<void>;
  isActive(id: string, at: Date): Promise<boolean>;
  extend(id: string, at: Date, expiresAt: Date): Promise<boolean>;
  revoke(id: string): Promise<void>;
}

export class InMemoryAuthSessions implements AuthSessionRepository {
  private readonly sessions = new Map<string, number>();

  async create(id: string, expiresAt: Date) {
    for (const [key, deadline] of this.sessions) if (deadline <= Date.now()) this.sessions.delete(key);
    this.sessions.set(id, expiresAt.getTime());
  }

  async isActive(id: string, at: Date) {
    return (this.sessions.get(id) ?? -Infinity) > at.getTime();
  }

  async extend(id: string, at: Date, expiresAt: Date) {
    const deadline = this.sessions.get(id);
    if (deadline === undefined || deadline <= at.getTime()) return false;
    this.sessions.set(id, Math.max(deadline, expiresAt.getTime()));
    return true;
  }

  async revoke(id: string) { this.sessions.delete(id); }
}
