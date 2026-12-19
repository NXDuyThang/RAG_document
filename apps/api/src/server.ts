import app, { defaultRepositories } from "./app";
import { env } from "./config/env";
import { closeDatabase, connectDatabase } from "./infrastructure/mongodb/connection";
import { startProcessingWorker } from "./infrastructure/queue/ProcessingWorker";

async function start(): Promise<void> {
  await connectDatabase();
  await defaultRepositories.users.ensureIndexes();
  await defaultRepositories.authSessions.ensureIndexes();
  await defaultRepositories.audits.ensureIndexes();
  await defaultRepositories.masterData.ensureIndexes();
  await defaultRepositories.documents.ensureIndexes();
  await defaultRepositories.recentlyOpened.ensureIndexes();
  await defaultRepositories.bookmarks.ensureIndexes();
  await defaultRepositories.notifications.ensureIndexes();
  await defaultRepositories.workflows.ensureIndexes();
  await defaultRepositories.publicDocumentShares.ensureIndexes();
  await defaultRepositories.documentAudio.ensureIndexes();
  await defaultRepositories.processingRepository.ensureIndexes();
  await defaultRepositories.relations.ensureIndexes();
  await defaultRepositories.searchRepository.ensureIndexes();
  await defaultRepositories.chatRepository.ensureIndexes();
  await defaultRepositories.feedbackRepository.ensureIndexes();
  const summaryBackfillIds = await defaultRepositories.processingService.prepareMissingSummaries();
  if (summaryBackfillIds.length > 0) console.log(JSON.stringify({ event: "document_summary_backfill_queued", count: summaryBackfillIds.length }));
  const stopWorker = await startProcessingWorker(defaultRepositories.processingService, defaultRepositories.processingQueue, env.PROCESSING_SWEEP_INTERVAL_MS, () => console.error(JSON.stringify({ event: "processing_sweep_failed" })));
  const stopSummaryWorker = await startProcessingWorker(defaultRepositories.summaryService, defaultRepositories.summaryQueue, env.PROCESSING_SWEEP_INTERVAL_MS, () => console.error(JSON.stringify({ event: "summary_sweep_failed" })));
  const server = app.listen(env.API_PORT, () => console.log(JSON.stringify({
    event: "server_started",
    port: env.API_PORT,
    auth_driver: env.ADMIN_AUTH_DRIVER,
    llm_provider: defaultRepositories.generation.provider,
    llm_model: defaultRepositories.generation.model,
    planner_provider: defaultRepositories.planner.provider,
    summary_provider: env.AI_SUMMARY_PROVIDER,
    revision: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? "local",
  })));
  server.headersTimeout = 15_000;
  server.requestTimeout = 180_000;
  const shutdown = () => { stopWorker(); stopSummaryWorker(); const questionsStopped = app.locals.stopDocumentQuestions(); server.close(() => { void Promise.allSettled([app.locals.stopDocumentAudio(), questionsStopped]).finally(() => closeDatabase()).finally(() => process.exit(0)); }); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void start().catch((error: unknown) => { console.error(JSON.stringify({ event: "server_start_failed", message: error instanceof Error ? error.message : "Unknown error" })); process.exit(1); });
