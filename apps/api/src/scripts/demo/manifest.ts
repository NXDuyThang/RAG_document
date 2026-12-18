import { readFileSync } from "node:fs";
import { join } from "node:path";

const headers = {
  documents: "dataset_id,document_code,title,department_code,category_code,document_kind,parent_code,source_page_url,original_file_name,original_format,original_sha256,ingest_file_name,ingest_format,ingest_sha256,access_level,allowed_department_codes,allowed_usernames,verification_status",
  document_relations: "relation_id,source_code,target_code,relation_type,direction,evidence_type,evidence_url,verification_status,notes",
  permission_matrix: "test_id,username,role,department_code,status,resource_selector,expected_result,reason",
  rag_questions: "question_id,question,user_context,expected_document_codes,expected_answer,answerability,verification_status,notes"
};
export type Row = Record<string, string>;
export function readText(path: string) {
  return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path));
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let fields: string[] = [], value = "", quoted = false, closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === "," || c === "\n" || c === "\r") {
      fields.push(value.trim());
      if (c !== ",") {
        if (fields.length > 1 || fields[0]) rows.push(fields);
        fields = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
      }
      value = "";
      closed = false;
    } else if (closed || (c === '"' && value.length)) throw new Error("CSV quoting");
    else if (c === '"') quoted = true;
    else value += c;
  }
  if (quoted) throw new Error("CSV quoting");
  return rows;
}

export function table(root: string, name: keyof typeof headers, errors: string[]): Row[] {
  const file = name + ".csv";
  try {
    const [header, ...rows] = parseCsv(readText(join(root, file)));
    const keys = headers[name].split(",");
    if (!header || header.length !== keys.length || !keys.every(k => header.includes(k)) ||
        !rows.length || rows.some(r => r.length !== keys.length)) throw new Error();
    const ids = new Set<string>();
    return rows.map((cells, index) => {
      const row: Row = Object.fromEntries(header.map((k, i) => [k, cells[i]!]));
      const id = row[keys[0]!] ?? "";
      if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id)) errors.push(file + " #" + (index + 1) + ": ID");
      ids.add(id);
      return row;
    });
  } catch {
    errors.push(file + ": missing, invalid UTF-8 or CSV structure");
    return [];
  }
}
