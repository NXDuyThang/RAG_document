import app, { defaultRepositories } from "./app";
import { env } from "./config/env";
import { closeDatabase, connectDatabase } from "./infrastructure/mongodb/connection";

async function start(): Promise<void> {
  await connectDatabase();
  await defaultRepositories.users.ensureIndexes();
  await defaultRepositories.masterData.ensureIndexes();
  await defaultRepositories.documents.ensureIndexes();
  await defaultRepositories.recentlyOpened.ensureIndexes();
  await defaultRepositories.processingRepository.ensureIndexes();
  await defaultRepositories.relations.ensureIndexes();
  await defaultRepositories.searchRepository.ensureIndexes();
  await defaultRepositories.processingService.recoverOnStartup();
  for (const documentId of await defaultRepositories.processingService.pendingDocumentIds()) await defaultRepositories.processingQueue.enqueue({ documentId });
  const server = app.listen(env.API_PORT, () => console.log(JSON.stringify({
    event: "server_started",
    port: env.API_PORT,
    auth_driver: env.ADMIN_AUTH_DRIVER,
    revision: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? "local",
  })));
  const shutdown = () => server.close(() => { void closeDatabase().finally(() => process.exit(0)); });
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void start().catch((error: unknown) => { console.error(JSON.stringify({ event: "server_start_failed", message: error instanceof Error ? error.message : "Unknown error" })); process.exit(1); });
