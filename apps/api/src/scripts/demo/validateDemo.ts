import { resolve } from "node:path";
import { checkEvidence } from "./evidence";
import { table } from "./manifest";

const departments = ["TCHC", "PDT", "CTSV", "KHCN"];
const users = new Map(departments.map(d => ["user_" + d.toLowerCase(), d]));
users.set("admin", "ADMIN");
users.set("locked_user", "TCHC");
const list = (s = "") => s ? s.split(";").map(v => v.trim()) : [];

function cyclic(graph: Map<string, string[]>) {
  const active = new Set<string>(), done = new Set<string>();
  function visit(code: string): boolean {
    if (done.has(code)) return false;
    if (active.has(code)) return true;
    active.add(code);
    if (graph.get(code)?.some(visit)) return true;
    active.delete(code);
    done.add(code);
    return false;
  }
  return [...graph.keys()].some(visit);
}

export async function validateDemo(root: string) {
  const errors: string[] = [];
  const docs = table(root, "documents", errors);
  const relations = table(root, "document_relations", errors);
  const permissions = table(root, "permission_matrix", errors);
  const questions = table(root, "rag_questions", errors);
  const codes = new Set(docs.map(d => d.document_code));
  if (docs.length !== 25 || codes.size !== docs.length) errors.push("Expected 25 distinct document codes");
  if (relations.length < 15) errors.push("Expected at least 15 relations");
  for (const department of departments) {
    for (const level of ["PUBLIC", "DEPARTMENT", "RESTRICTED"]) {
      if (!docs.some(d => d.department_code === department && d.access_level === level))
        errors.push(department + ": missing " + level);
    }
  }
  for (const [i, d] of docs.entries()) {
    const label = "documents.csv #" + (i + 1);
    const groups = list(d.allowed_department_codes), names = list(d.allowed_usernames);
    if (!d.document_code || !d.title || !departments.includes(d.department_code!) ||
        !["PUBLIC", "DEPARTMENT", "RESTRICTED"].includes(d.access_level!) ||
        !["QUY_TRINH", "BIEU_MAU"].includes(d.category_code!) ||
        !["PROCESS", "FORM"].includes(d.document_kind!) ||
        (d.parent_code && (!codes.has(d.parent_code) || d.parent_code === d.document_code)) ||
        groups.some(g => !departments.includes(g)) || names.some(n => !users.has(n)) ||
        (d.access_level === "RESTRICTED") !== Boolean(groups.length + names.length))
      errors.push(label + ": invalid metadata, parent or access list");
    if (d.verification_status !== "VERIFIED") errors.push(label + ": not VERIFIED");
    else await checkEvidence(root, d, label, errors);
  }
  const pairs = new Set<string>(), replacements = new Map<string, string[]>();
  relations.forEach((r, i) => {
    const label = "document_relations.csv #" + (i + 1);
    const from = r.source_code!, to = r.target_code!, pair = JSON.stringify([from, to]);
    if (!codes.has(from) || !codes.has(to) || from === to || pairs.has(pair) ||
        !["REFERENCES", "ATTACHMENT", "REPLACES", "RELATED"].includes(r.relation_type!) ||
        !r.evidence_type || !/^https?:\/\/\S+$/i.test(r.evidence_url!))
      errors.push(label + ": invalid or duplicate relation");
    pairs.add(pair);
    if (r.relation_type === "REPLACES") replacements.set(from, [...(replacements.get(from) ?? []), to]);
    if (r.verification_status !== "VERIFIED") errors.push(label + ": not VERIFIED");
  });
  if (cyclic(replacements)) errors.push("REPLACES cycle");
  permissions.forEach((p, i) => {
    if (users.get(p.username!) !== p.department_code || !p.department_code ||
        p.role !== (p.username === "admin" ? "ADMIN" : "USER") ||
        p.status !== (p.username === "locked_user" ? "LOCKED" : "ACTIVE") ||
        !p.resource_selector || !["ALLOW", "DENY"].includes(p.expected_result!))
      errors.push("permission_matrix.csv #" + (i + 1) + ": invalid account or expectation");
  });
  questions.forEach((q, i) => {
    const refs = list(q.expected_document_codes);
    if (!q.question || !users.has(q.user_context!) || refs.some(code => !codes.has(code)) ||
        !["VERIFIED", "UNVERIFIED"].includes(q.verification_status!) ||
        (q.verification_status === "VERIFIED" && (!q.answerability || q.answerability === "UNKNOWN" ||
          (q.answerability === "ANSWERABLE" && (!q.expected_answer || !refs.length)))))
      errors.push("rag_questions.csv #" + (i + 1) + ": invalid question or references");
  });
  return { errors, documents: docs.length, relations: relations.length,
    unverifiedQuestions: questions.filter(q => q.verification_status === "UNVERIFIED").length };
}

if (require.main === module) {
  if (process.argv.length !== 3 || process.argv[2] !== "--validate") {
    console.error("Usage: npm run seed:demo -- --validate (read-only)");
    process.exitCode = 2;
  } else {
    validateDemo(resolve("data/demo")).then(result => {
      console.log("Documents: %d | Relations: %d | Unverified RAG questions excluded: %d",
        result.documents, result.relations, result.unverifiedQuestions);
      for (const error of result.errors) console.error(error);
      console.log("Validation errors: %d", result.errors.length);
      if (result.errors.length) process.exitCode = 1;
    }).catch(() => { console.error("Cannot validate demo dataset"); process.exitCode = 1; });
  }
}
