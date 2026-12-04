import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env";
import { SemanticConversationPlanner } from "../domain/rag/SemanticConversationPlanner";
import type { SearchRepository } from "../domain/search/types";
import type { ChatRepository } from "../domain/rag/types";
import type { UserRecord } from "../domain/auth/types";
import { createOllamaProviders } from "../infrastructure/ollama/createOllamaProviders";
import { createPlannerProvider } from "../infrastructure/openai/createPlannerProvider";
import { RagTrace } from "../domain/rag/RagTrace";

async function main() {
  const requested = process.argv.slice(2);
  if (requested.length > 1 || (requested.length === 1 && !["ollama", "openai", "both"].includes(requested[0]!))) throw new Error("Usage: npm run benchmark:planner -- [ollama|openai|both]");
  const mode = requested[0] ?? "both";
  const local = createOllamaProviders(env).llm;
  const user = { id: "synthetic-user", role: "USER", status: "ACTIVE" } as UserRecord;
  const document = { id: "64c000000000000000000001", document_code: "DEMO01", title: "Quy trình thử nghiệm", version: "1" };
  const repository = { findAuthorizedDocuments: async () => [document] } as unknown as SearchRepository;
  const chats = { findLatestTurnBySession: async () => null, findRecentBySession: async () => [] } as unknown as ChatRepository;
  const rows: Record<string, unknown>[] = [];
  for (const provider of ["ollama", "openai"] as const) {
    if (mode !== "both" && mode !== provider) continue;
    if (provider === "openai" && (!env.OPENAI_API_KEY.trim() || !env.OPENAI_PLANNER_MODEL.trim())) {
      rows.push({ provider, status: "not_run", reason: "Configure OPENAI_API_KEY and OPENAI_PLANNER_MODEL in backend .env" }); continue;
    }
    const selected = createPlannerProvider({ ...env, RAG_PLANNER_PROVIDER: provider }, local);
    // Identical synthetic questions and scope for both providers. No private database data.
    for (const [id, question] of [["selected-summary", "Tóm tắt tài liệu này"], ["context-question", "Hồ sơ trong tài liệu này phải nộp vào lúc nào?"]] as const) {
      const trace = new RagTrace();
      try {
        const plan = await trace.measure("interpretation_ms", () => new SemanticConversationPlanner(selected.llm, repository, chats, {
          turns: 6, chars: 6000, timeoutMs: selected.timeoutMs, maxSources: 20,
          maxOutputTokens: selected.maxOutputTokens, includeHistoryAnswers: selected.includeHistoryAnswers,
          onMetrics: trace.plannerMetrics, onModelCall: () => trace.selectPlanner(provider, selected.model),
        }).resolve({ question, filters: { document_ids: [document.id] } }, user, null));
        const correct = !plan.clarification && plan.filters?.document_ids?.includes(document.id);
        rows.push({ case: id, provider, status: correct ? "passed" : "needs_review", ...trace.report() });
      } catch {
        rows.push({ case: id, provider, status: "failed", ...trace.report() });
      }
    }
  }
  const directory = path.resolve(__dirname, "../../../../tmp/planner-benchmark");
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, `${Date.now()}.json`);
  await writeFile(file, JSON.stringify({ scope: "Synthetic interpretation benchmark only; excludes retrieval and Ollama answer generation. Not a production latency guarantee.", rows }, null, 2));
  console.table(rows.map(({ case: id, provider, status, total_ms, planner_openai_request_ms, planner_ollama_generate_ms }) => ({ case: id, provider, status, total_ms, planner_openai_request_ms, planner_ollama_generate_ms })));
  console.log(`Report: ${file}`);
  if (rows.some((row) => row.status === "failed" || row.status === "needs_review") || (mode === "openai" && rows.some((row) => row.status === "not_run"))) process.exitCode = 1;
}
void main().catch(() => { console.error("Planner benchmark could not run. Check backend configuration and provider availability; no private errors printed."); process.exitCode = 1; });
