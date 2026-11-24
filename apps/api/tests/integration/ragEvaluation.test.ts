import request from "supertest";
import dataset from "../datasets/rag-context.v1.json";
import { ragFixture } from "../helpers/ragFixture";
import { understandQuery, type QueryIntent } from "../../src/domain/rag/queryUnderstanding";
import type { RagFilters } from "../../src/domain/rag/types";

type Alias = "A" | "B" | "C" | "missing";
interface Expected {
  intent?: QueryIntent; status: string; sources: Alias[];
  model: "none" | "general" | "rag" | "summary" | "retrieval_only";
  http?: number; total?: number; listed?: Alias[]; table?: boolean; clarify?: boolean; answerContains?: string;
}
interface Scenario {
  id: string; split: "development" | "holdout"; question: string; scope?: Alias;
  actor?: "admin" | "usera" | "userb" | "none"; history?: string[];
  setup?: "pending" | "empty" | "expired_share" | "revoked_share";
  revokeAfterHistory?: boolean; newSession?: boolean; rewriteQuestion?: string; expected?: Partial<Expected>;
  titles?: { A: string; B: string; C?: string }; codes?: { A: string; B: string; C?: string }; failHistory?: boolean;
}
interface Group { name: string; scope?: Alias; titles?: { A: string; B: string; C?: string }; codes?: { A: string; B: string; C?: string }; expected: Expected; cases: Scenario[] }
const groups = dataset.groups as Group[];
const cases = groups.flatMap((group) => group.cases.map((row) => ({ ...row, group: group.name, titles: row.titles ?? group.titles, codes: row.codes ?? group.codes, scope: row.scope ?? group.scope, expected: { ...group.expected, ...row.expected } })));

describe("RAG context dataset v1", () => {
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;
  beforeAll(() => { log = jest.spyOn(console, "log").mockImplementation(() => undefined); error = jest.spyOn(console, "error").mockImplementation(() => undefined); });
  afterAll(() => { log.mockRestore(); error.mockRestore(); });

  test("dataset has unique, annotated scenarios and separate development and holdout splits", () => {
    expect(cases).toHaveLength(150);
    expect(new Set(cases.map((row) => row.id)).size).toBe(cases.length);
    expect(cases.filter((row) => row.split === "holdout")).toHaveLength(24);
    for (const group of groups) {
      expect(group.cases.some((row) => row.split === "development")).toBe(true);
    }
  });

  test.each(cases.map((row) => ({ ...row, label: `${row.split} / ${row.group} / ${row.id}: ${row.question}` })))("$label", async (row) => {
    const f = await ragFixture(100, true);
    f.repository.documents[1]!.title = "baocao";
    if (row.titles) { f.repository.documents[0]!.title = row.titles.A; f.repository.documents[1]!.title = row.titles.B; }
    const ids: Record<Alias, string> = { A: f.repository.documents[0]!.id, B: f.repository.documents[1]!.id, C: "64c000000000000000000003", missing: "64c000000000000000000099" };
    if (row.codes) { f.repository.documents[0]!.document_code = row.codes.A; f.repository.documents[1]!.document_code = row.codes.B; }
    if (row.titles?.C && row.codes?.C) {
      f.repository.documents.push({ ...f.repository.documents[0]!, id: ids.C, title: row.titles.C, document_code: row.codes.C });
      f.repository.chunks.push({ ...f.repository.chunks[0]!, key: "64e000000000000000000003", document_id: ids.C, content: "Nội dung kiểm thử của tài liệu thứ ba." });
    }
    // A model double tests orchestration, not language-model answer quality.
    // It reads supplied context only; it never chooses a source from expected labels.
    let readingHistory = true;
    f.llm.complete.mockImplementation(async (input) => {
      if (readingHistory && row.failHistory) return JSON.stringify({ status: "NO_CONTEXT" });
      if (input.systemPrompt.startsWith("Trả lời ngắn gọn")) return JSON.stringify({ status: "ANSWERED", answer: "Câu trả lời kiến thức phổ thông giả lập." });
      if (input.systemPrompt.startsWith("Diễn giải")) return JSON.stringify(row.rewriteQuestion ? { question: row.rewriteQuestion } : { clarify: true });
      const titles = [...input.userPrompt.matchAll(/\[(C\d+)\]\nDOCUMENT_ID: ([^\n]+)\nCODE: [^\n]*\nTITLE: ([^\n]+)/gu)];
      const table = input.systemPrompt.includes("Bắt buộc trình bày bảng Markdown");
      const answer = table ? `| Tài liệu | Nội dung |\n| --- | --- |\n${titles.map((match) => `| ${match[3]} | Nội dung kiểm thử |`).join("\n")}` : titles.map((match) => `${match[3]}: Nội dung kiểm thử.`).join("\n");
      return JSON.stringify({ status: "COMPLETED", answer, citation_keys: titles.map((match) => match[1]) });
    });
    const actor = row.actor ?? "userb";
    const token = actor === "admin" ? f.adminToken : actor === "usera" ? f.userAToken : f.userBToken;
    const ask = (question: string, filters?: RagFilters, session = row.id) => {
      const req = request(f.app).post("/api/v1/rag/query");
      if (actor !== "none") req.set("authorization", `Bearer ${token}`);
      return req.send({ question, session_id: session, ...(filters ? { filters } : {}) });
    };
    for (const question of row.history ?? []) {
      const previous = await ask(question);
      expect(previous.status).toBe(200);
      expect(row.failHistory ? ["NO_CONTEXT"] : ["COMPLETED", "CATALOG", "CONVERSATION"]).toContain(previous.body.data.status);
    }
    readingHistory = false;
    if (row.setup === "pending" || row.revokeAfterHistory) f.repository.documents[1]!.status = "PENDING";
    if (row.setup === "empty") f.repository.chunks.length = 0;
    if (row.setup === "expired_share") f.shareRecords[0]!.expires_at = new Date(0);
    if (row.setup === "revoked_share") f.shareRecords[0]!.revoked_at = new Date();
    f.llm.complete.mockClear(); f.embeddings.embedBatch.mockClear(); f.repository.candidateCalls.length = 0;
    const read = jest.spyOn(f.repository, "readDocumentChunks");
    const filters = row.scope ? { document_ids: [ids[row.scope]] } : undefined;
    if (row.expected.intent) expect(understandQuery(row.question, filters).intent).toBe(row.expected.intent);
    const response = await ask(row.question, filters, row.newSession ? `${row.id}-new` : row.id);
    expect(response.status).toBe(row.expected.http ?? 200);
    if (response.status !== 200) {
      expect(f.llm.complete).not.toHaveBeenCalled();
      expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
      return;
    }
    const result = response.body.data;
    expect(result.status).toBe(row.expected.status);
    expect([...new Set(result.citations.map((citation: { document_id: string }) => citation.document_id))].sort()).toEqual(row.expected.sources.map((alias) => ids[alias]).sort());
    if (row.expected.total !== undefined) expect(result.total_documents).toBe(row.expected.total);
    if (row.expected.listed) expect(result.documents.map((document: { document_id: string }) => document.document_id)).toEqual(row.expected.listed.map((alias) => ids[alias]));
    if (row.expected.answerContains) expect(result.answer).toContain(row.expected.answerContains);
    if (row.expected.clarify) expect(result.answer).toMatch(/vui lòng|có thể hỏi|chỉ tra cứu/u);
    if (row.expected.model === "none" || row.expected.model === "retrieval_only") expect(f.llm.complete).not.toHaveBeenCalled();
    else {
      expect(f.llm.complete).toHaveBeenCalledTimes(row.rewriteQuestion ? 2 : 1);
      if (row.rewriteQuestion) {
        const rewrite = f.llm.complete.mock.calls[0]![0];
        expect(rewrite.systemPrompt).toContain("Diễn giải");
        expect(JSON.parse(rewrite.userPrompt).history).toHaveLength(row.history!.length);
      }
      const input = f.llm.complete.mock.calls.at(-1)![0];
      if (row.expected.model === "general") {
        expect(input.systemPrompt).toContain("kiến thức phổ thông");
        expect(input.userPrompt).not.toMatch(/DOCUMENT_ID|CONTENT:|baocao|Nhân viên nộp/u);
      } else {
        expect(input.systemPrompt.includes("Tóm tắt riêng từng tài liệu")).toBe(row.expected.model === "summary");
        for (const [alias, id] of Object.entries(ids)) expect(input.userPrompt.includes(`DOCUMENT_ID: ${id}\n`)).toBe(row.expected.sources.includes(alias as Alias));
        if (row.expected.table !== undefined) expect(input.systemPrompt.includes("Bắt buộc trình bày bảng Markdown")).toBe(row.expected.table);
      }
    }
    if (row.expected.model === "rag" || row.expected.model === "retrieval_only") expect(f.embeddings.embedBatch).toHaveBeenCalledTimes(1);
    else expect(f.embeddings.embedBatch).not.toHaveBeenCalled();
    if (row.expected.model === "summary") expect(read).toHaveBeenCalled();
    if (row.expected.model === "none" || row.expected.model === "general") {
      expect(f.repository.candidateCalls).toHaveLength(0);
      expect(read).not.toHaveBeenCalled();
    }
    if (actor === "usera") expect(JSON.stringify(response.body)).not.toMatch(/baocao|Bí mật phòng B|Nội dung tuyệt mật/u);
  });
});
