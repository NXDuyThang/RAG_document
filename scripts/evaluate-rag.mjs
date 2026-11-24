import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const split = args.length === 0 ? "all" : args.length === 2 && args[0] === "--split" ? args[1] : undefined;
if (!["all", "development", "holdout"].includes(split)) {
  console.error("Usage: npm run test:rag-eval -- [--split development|holdout|all]");
  process.exit(2);
}
if (!process.env.npm_execpath) {
  console.error("Run this evaluator through npm run test:rag-eval.");
  process.exit(2);
}
const directory = path.join(root, "tmp", "rag-evaluation");
await mkdir(directory, { recursive: true });
const rawFile = path.join(directory, `jest-${split}.json`);
const summaryFile = path.join(directory, `summary-${split}.json`);
// Reports from earlier runs must never be mistaken for this invocation.
await writeFile(rawFile, "null\n");
await writeFile(summaryFile, JSON.stringify({ status: "running", split, started_at: new Date().toISOString() }, null, 2));
const command = [process.env.npm_execpath, "run", "test:integration", "--workspace", "@document-rag/api", "--", "--runTestsByPath", "tests/integration/ragEvaluation.test.ts", "--json", `--outputFile=${rawFile}`];
if (split !== "all") command.push("--testNamePattern", split);
const exitCode = await new Promise((resolve) => {
  const child = spawn(process.execPath, command, { cwd: root, stdio: "inherit", windowsHide: true });
  child.once("error", (error) => { console.error(error.message); resolve(1); });
  child.once("exit", (code) => resolve(code ?? 1));
});
const raw = JSON.parse(await readFile(rawFile, "utf8"));
const dataset = JSON.parse(await readFile(path.join(root, "apps/api/tests/datasets/rag-context.v1.json"), "utf8"));
const assertions = raw?.testResults?.flatMap((suite) => suite.assertionResults ?? []) ?? [];
const groups = dataset.groups.map((group) => {
  const rows = group.cases.filter((row) => split === "all" || row.split === split);
  const results = rows.map((row) => assertions.find((assertion) => assertion.title.includes(`/ ${row.id}:`))?.status ?? "missing");
  return { group: group.name, total: rows.length, passed: results.filter((status) => status === "passed").length, failed: results.filter((status) => status === "failed").length, unverified: results.filter((status) => status !== "passed" && status !== "failed").length };
});
const totals = groups.reduce((sum, group) => ({ total: sum.total + group.total, passed: sum.passed + group.passed, failed: sum.failed + group.failed, unverified: sum.unverified + group.unverified }), { total: 0, passed: 0, failed: 0, unverified: 0 });
const success = exitCode === 0 && raw?.success === true && totals.total > 0 && totals.passed === totals.total;
const summary = { dataset_version: dataset.version, evaluated_at: new Date().toISOString(), split, model: "mock", status: success ? "passed" : "failed", ...totals, groups, limitation: "Measures routing, context, authorization and source plumbing against synthetic fixtures; does not measure real Ollama answer quality." };
await writeFile(summaryFile, `${JSON.stringify(summary, null, 2)}\n`);
console.table(groups);
console.log(`${totals.passed}/${totals.total} scenarios passed. Report: ${path.relative(root, summaryFile)}`);
process.exitCode = success ? 0 : 1;
