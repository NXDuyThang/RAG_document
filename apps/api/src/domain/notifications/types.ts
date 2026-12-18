import type { NotificationDto } from "@document-rag/contracts";
import type { UserRecord } from "../auth/types";

export interface NotificationRepository {
  ensureIndexes(): Promise<void>;
  list(actor: UserRecord, page: number, limit: number): Promise<{ data: NotificationDto[]; total: number; unread: number }>;
  markRead(actor: UserRecord, ids: string[]): Promise<void>;
}
