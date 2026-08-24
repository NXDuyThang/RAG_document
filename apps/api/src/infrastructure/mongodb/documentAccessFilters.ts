import { ObjectId, type Filter } from "mongodb";
import type { UserRecord } from "../../domain/auth/types";
import { DocumentAccessService, type DocumentAccessContext } from "../../domain/access/DocumentAccessService";

export interface MongoAccessDocument {
  _id: ObjectId;
  department_id: ObjectId;
  access_level: "PUBLIC" | "DEPARTMENT" | "RESTRICTED";
  allowed_department_ids: ObjectId[];
  allowed_user_ids: ObjectId[];
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  deleted_at?: Date;
}

export function buildMongoReadableDocumentFilter(service: DocumentAccessService, user: UserRecord, context: DocumentAccessContext = "CONSUME"): Filter<MongoAccessDocument> {
  return service.buildReadableDocumentFilter(user, context, (id) => new ObjectId(id)) as Filter<MongoAccessDocument>;
}

export function buildMongoReadableRelationTargetFilter(service: DocumentAccessService, user: UserRecord, targetIds: string[]): Filter<MongoAccessDocument> {
  return service.buildReadableRelationTargetFilter(user, targetIds, (id) => new ObjectId(id)) as Filter<MongoAccessDocument>;
}
