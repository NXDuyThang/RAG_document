import { Collection, Db, MongoServerError, ObjectId } from "mongodb";
import { ConflictError } from "../../common/errors/httpErrors";
import type { DocumentRelationRecord, RelationRepository } from "../../domain/relations/types";
import type { RelationType } from "@document-rag/contracts";

interface Doc extends Omit<DocumentRelationRecord, "id" | "source_document_id" | "target_document_id" | "created_by"> {
  _id: ObjectId;
  source_document_id: ObjectId;
  target_document_id: ObjectId | null;
  created_by: ObjectId;
}

const oid = (id: string) => ObjectId.isValid(id) ? new ObjectId(id) : null;

function from(d: Doc): DocumentRelationRecord {
  const { _id, ...rest } = d;
  return {
    ...rest,
    id: _id.toHexString(),
    source_document_id: d.source_document_id.toHexString(),
    target_document_id: d.target_document_id?.toHexString() ?? null,
    created_by: d.created_by.toHexString(),
  };
}

export class MongoRelationRepository implements RelationRepository {
  private readonly relations: Collection<Doc>;

  constructor(db: Db) {
    this.relations = db.collection<Doc>("document_relations");
  }

  async ensureIndexes() {
    await this.relations.createIndexes([
      { key: { source_document_id: 1, target_document_id: 1, target_url: 1, relation_type: 1 }, unique: true, name: "relations_unique_v2" },
      { key: { target_document_id: 1 }, name: "relations_target" },
    ]);
    try {
      await this.relations.dropIndex("relations_unique");
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 27) throw error;
    }
  }

  async create(record: Omit<DocumentRelationRecord, "id">) {
    const d = {
      ...record,
      _id: new ObjectId(),
      source_document_id: new ObjectId(record.source_document_id),
      target_document_id: record.target_document_id ? new ObjectId(record.target_document_id) : null,
      created_by: new ObjectId(record.created_by),
    } as Doc;

    try {
      await this.relations.insertOne(d);
      return from(d);
    } catch (e) {
      if (e instanceof MongoServerError && e.code === 11000) {
        throw new ConflictError("Relation already exists");
      }
      throw e;
    }
  }

  async findById(id: string) {
    const _id = oid(id);
    if (!_id) return null;
    const d = await this.relations.findOne({ _id });
    return d ? from(d) : null;
  }

  async delete(id: string) {
    const _id = oid(id);
    if (!_id) return false;
    const res = await this.relations.deleteOne({ _id });
    return res.deletedCount > 0;
  }

  async findOutgoing(sourceId: string) {
    const _sourceId = oid(sourceId);
    if (!_sourceId) return [];
    const docs = await this.relations.find({ source_document_id: _sourceId }).toArray();
    return docs.map(from);
  }

  async findIncoming(targetId: string) {
    const _targetId = oid(targetId);
    if (!_targetId) return [];
    const docs = await this.relations.find({ target_document_id: _targetId }).toArray();
    return docs.map(from);
  }

  async findRelated(documentId: string) {
    const _id = oid(documentId);
    if (!_id) return [];
    const docs = await this.relations.find({
      relation_type: "RELATED",
      $or: [{ source_document_id: _id }, { target_document_id: _id }],
    }).toArray();
    return docs.map(from);
  }

  async exists(sourceId: string, targetId: string, type: RelationType) {
    const s = oid(sourceId);
    const t = oid(targetId);
    if (!s || !t) return false;
    const d = await this.relations.findOne({ source_document_id: s, target_document_id: t, relation_type: type }, { projection: { _id: 1 } });
    return d !== null;
  }
}
