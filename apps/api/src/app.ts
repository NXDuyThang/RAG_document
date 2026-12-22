import { createGenerationProvider, type GenerationProviderSelection } from "./infrastructure/openai/createGenerationProvider";
import { createPlannerProvider, type PlannerProviderSelection } from "./infrastructure/openai/createPlannerProvider";
import cors from "cors";
import express, { Express } from "express";
import rateLimit from "express-rate-limit";
import type { HealthResponse } from "@document-rag/contracts";
import { env, parseDurationSeconds, parseNksAdminIdentifiers } from "./config/env";
import { requestLogger } from "./common/middleware/requestLogger";
import { errorHandler } from "./common/middleware/errorHandler";
import { AppError, NotFoundError } from "./common/errors/AppError";
import { TooManyRequestsError } from "./common/errors/httpErrors";
import { AuthService } from "./domain/auth/AuthService";
import type { AuthSessionRepository } from "./domain/auth/authSessions";
import { MongoAuthSessionRepository } from "./infrastructure/mongodb/authSessionRepository";
import type { AdminAuthProvider, AuditRepository, DepartmentRepository, UserRepository } from "./domain/auth/types";
import { createAuthRouter } from "./interfaces/http/authRoutes";
import { getDatabase } from "./infrastructure/mongodb/connection";
import { MongoAuditRepository, MongoDepartmentRepository, MongoUserRepository } from "./infrastructure/mongodb/authRepositories";
import type { MasterDataRepository } from "./domain/masterData/types";
import { MasterDataService } from "./domain/masterData/MasterDataService";
import { createMasterDataRouter } from "./interfaces/http/masterDataRoutes";
import { MongoMasterDataRepository } from "./infrastructure/mongodb/masterDataRepository";
import type { DocumentBookmarkRepository, DocumentRepository, RecentlyOpenedRepository } from "./domain/documents/types";
import { DocumentService } from "./domain/documents/DocumentService";
import { DocumentAccessService } from "./domain/access/DocumentAccessService";
import { createDocumentRouter } from "./interfaces/http/documentRoutes";
import { MongoDocumentBookmarkRepository, MongoDocumentRepository, MongoRecentlyOpenedRepository } from "./infrastructure/mongodb/documentRepository";
import { LocalStorageProvider } from "./infrastructure/storage/LocalStorageProvider";
import { GoogleDriveStorageProvider } from "./infrastructure/storage/GoogleDriveStorageProvider";
import { DefaultStorageService } from "./infrastructure/storage/StorageService";
import { InMemoryProcessingQueue } from "./infrastructure/queue/InMemoryProcessingQueue";
import { buildMongoReadableDocumentFilter } from "./infrastructure/mongodb/documentAccessFilters";
import type { StorageService } from "./infrastructure/storage/StorageService";
import type { ProcessingQueue } from "./infrastructure/queue/ProcessingQueue";
import { ProcessingService } from "./domain/processing/ProcessingService";
import { DefaultTextExtractor, DocxTextExtractor, PdfTextExtractor } from "./domain/processing/TextExtractor";
import { MongoProcessingRepository } from "./infrastructure/mongodb/processingRepository";
import { createOllamaProviders } from "./infrastructure/ollama/createOllamaProviders";
import { DocumentSummaryService } from "./domain/processing/DocumentSummaryService";
import { createOcrProvider } from "./infrastructure/createOcrProvider";
import { ProcessingMetrics } from "./domain/processing/ProcessingMetrics";
import type { RelationRepository } from "./domain/relations/types";
import { RelationService } from "./domain/relations/RelationService";
import { MongoRelationRepository } from "./infrastructure/mongodb/relationRepository";
import { createRelationRouter } from "./interfaces/http/relationRoutes";
import type { SearchRepository } from "./domain/search/types";
import { SearchService } from "./domain/search/SearchService";
import { MongoSearchRepository } from "./infrastructure/mongodb/searchRepository";
import { createSearchRouter } from "./interfaces/http/searchRoutes";
import { NksAdminAuthProvider } from "./infrastructure/nks/NksAdminAuthProvider";
import { SourceDocumentReadingService } from "./domain/documents/SourceDocumentReadingService";
import { DocumentPreviewService, LibreOfficePdfConverter, LibreOfficeWordConverter, type PdfRenditionConverter } from "./domain/documents/DocumentPreviewService";
import { DocumentSummaryGenerator } from "./domain/processing/DocumentSummaryGenerator";
import type { ChatRepository } from "./domain/rag/types";
import { RagService } from "./domain/rag/RagService";
import { ReadOnlyDocumentAgent } from "./domain/rag/ReadOnlyDocumentAgent";
import { MongoChatRepository } from "./infrastructure/mongodb/ragRepository";
import { createRagRouter } from "./interfaces/http/ragRoutes";
import { AttachmentQuestionService } from "./domain/rag/AttachmentQuestionService";
import type { LlmProvider } from "./infrastructure/ollama/LlmProvider";
import type { ChatHistoryRepository, FeedbackRepository, MetricsRepository } from "./domain/history/types";
import { HistoryService } from "./domain/history/HistoryService";
import { MongoFeedbackRepository, MongoMetricsRepository } from "./infrastructure/mongodb/historyRepository";
import { createHistoryRouter } from "./interfaces/http/historyRoutes";
import type { PublicDocumentShareRepository } from "./domain/publicShares/types";
import { PublicDocumentShareService } from "./domain/publicShares/PublicDocumentShareService";
import { MongoPublicDocumentShareRepository } from "./infrastructure/mongodb/publicDocumentShareRepository";
import { createPublicDocumentRouter } from "./interfaces/http/publicDocumentRoutes";
import type { SpeechProvider } from "./infrastructure/elevenlabs/SpeechProvider";
import { createDocumentAudioProvider } from "./infrastructure/speech/createDocumentAudioProvider";
import { DocumentAudioService } from "./domain/documentAudio/DocumentAudioService";
import type { DocumentAudioRepository } from "./domain/documentAudio/types";
import { MongoDocumentAudioRepository } from "./infrastructure/mongodb/documentAudioRepository";
import { createDocumentAudioRouter } from "./interfaces/http/documentAudioRoutes";
import type { NotificationRepository } from "./domain/notifications/types";
import { MongoNotificationRepository } from "./infrastructure/mongodb/notificationRepository";
import { createNotificationRouter } from "./interfaces/http/notificationRoutes";
import { MongoDocumentWorkflows, type DocumentWorkflows } from "./infrastructure/mongodb/documentWorkflows";
import { documentWorkflowRoutes } from "./interfaces/http/documentWorkflowRoutes";
import { createAuditRouter } from "./interfaces/http/auditRoutes";
import { DocumentQuestionSuggestions } from "./domain/rag/DocumentQuestionSuggestions";
import { createDocumentQuestionRouter } from "./interfaces/http/documentQuestionRoutes";

export interface AppDependencies { users: UserRepository; authSessions?: AuthSessionRepository; departments: DepartmentRepository; audits: AuditRepository; masterData: MasterDataRepository; documents?: DocumentRepository; recentlyOpened?: RecentlyOpenedRepository; bookmarks?: DocumentBookmarkRepository; publicDocumentShares?: PublicDocumentShareRepository; storage?: StorageService; processingQueue?: ProcessingQueue; processingService?: ProcessingService; processingRepository?: import("./domain/processing/types").ProcessingRepository; relations?: RelationRepository; searchRepository?: SearchRepository; embeddingProvider?: import("./infrastructure/ollama/EmbeddingProvider").EmbeddingProvider; chatRepository?: ChatRepository; ragLlmProvider?: LlmProvider; planner?: PlannerProviderSelection; generation?: GenerationProviderSelection; historyRepository?: ChatHistoryRepository; feedbackRepository?: FeedbackRepository; metricsRepository?: MetricsRepository; adminAuthProvider?: AdminAuthProvider; previewConverter?: PdfRenditionConverter; speechProvider?: SpeechProvider; loginLimit?: number; searchLimit?: number; ragLimit?: number; ttsLimit?: number; jwtSecret?: string; jwtTtl?: string; jwtTtlSeconds?: number; bcryptRounds?: number; defaultUserDepartmentName?: string }

export function createApp(dependencies: AppDependencies, plannerEnabled = env.RAG_SEMANTIC_PLANNER_ENABLED, apiRateLimit = env.API_RATE_LIMIT_PER_MINUTE): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  if (env.NODE_ENV === "production") app.set("trust proxy", "loopback");
  app.use(requestLogger);
  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    });
    next();
  });
  const webOrigin = new URL(env.WEB_ORIGIN).origin;
  app.use(cors({ origin: (origin, callback) => {
    callback(null, webOrigin !== "null" && origin === webOrigin);
  }, exposedHeaders: ["Retry-After"] }));
  app.use("/api/v1", rateLimit({
    windowMs: 60_000,
    limit: apiRateLimit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new TooManyRequestsError("Too many API requests")),
  }));
  app.use((req, _res, next) => {
    const acceptsPassword = (req.method === "POST" && /^\/api\/v1\/(?:auth\/login|users(?:\/bulk)?)\/?$/i.test(req.path))
      || (req.method === "PATCH" && /^\/api\/v1\/(?:auth\/profile\/password|users\/[^/]+)\/?$/i.test(req.path));
    if (env.NODE_ENV === "production" && acceptsPassword && !req.secure) return next(new AppError(400, "HTTPS_REQUIRED", "HTTPS is required"));
    next();
  });
  const standardJson = express.json({ limit: "1mb", inflate: false });
  const profileJson = express.json({ limit: Math.max(1_048_576, env.NKS_PROFILE_IMAGE_MAX_BYTES * 3), inflate: false });
  app.use((req, res, next) => {
    const isProfileImage = req.method === "PATCH" && /^\/api\/v1\/auth\/profile\/(?:avatar|cccd)\/?$/i.test(req.path);
    return (isProfileImage ? profileJson : standardJson)(req, res, next);
  });
  const service = new AuthService(dependencies.users, dependencies.departments, dependencies.audits, {
    jwtSecret: dependencies.jwtSecret ?? env.JWT_ACCESS_SECRET,
    jwtTtl: dependencies.jwtTtl ?? env.JWT_ACCESS_TTL,
    jwtTtlSeconds: dependencies.jwtTtlSeconds ?? parseDurationSeconds(env.JWT_ACCESS_TTL),
    bcryptRounds: dependencies.bcryptRounds ?? env.BCRYPT_ROUNDS,
    defaultUserDepartmentName: dependencies.defaultUserDepartmentName ?? env.NKS_DEFAULT_USER_DEPARTMENT_NAME,
  }, dependencies.adminAuthProvider, dependencies.authSessions);
  app.get("/api/v1/health", (_req, res) => { const body: HealthResponse = { status: "ok", timestamp: new Date().toISOString() }; res.json(body); });
  app.use("/api/v1", createAuditRouter(service, dependencies.audits, dependencies.users));
  app.locals.stopDocumentQuestions = async () => {};
  if (dependencies.documents && dependencies.searchRepository && dependencies.ragLlmProvider) {
    const suggestions = new DocumentQuestionSuggestions(dependencies.documents, dependencies.users, dependencies.searchRepository, dependencies.ragLlmProvider, { model: dependencies.generation?.model ?? env.OLLAMA_CHAT_MODEL, timeoutMs: dependencies.generation?.timeoutMs ?? env.RAG_LLM_TIMEOUT_MS, maxOutputTokens: dependencies.generation?.maxOutputTokens ?? env.RAG_MAX_OUTPUT_TOKENS, maxChars: env.RAG_MAX_CONTEXT_TOKENS * 4, samples: env.RAG_TOP_K, ttlMs: env.DOCUMENT_QUESTIONS_CACHE_TTL_MS, maxEntries: env.DOCUMENT_QUESTIONS_CACHE_MAX_ENTRIES, maxConcurrent: env.DOCUMENT_QUESTIONS_MAX_CONCURRENT });
    app.use("/api/v1", createDocumentQuestionRouter(service, suggestions, dependencies.ragLimit ?? env.RAG_RATE_LIMIT_PER_MINUTE));
    app.locals.stopDocumentQuestions = () => suggestions.close();
  }
  app.use("/api/v1", createAuthRouter(service, dependencies.loginLimit ?? env.LOGIN_RATE_LIMIT_PER_15_MINUTES));
  app.use("/api/v1", createMasterDataRouter(service, new MasterDataService(dependencies.masterData)));
  if (dependencies.notifications) app.use("/api/v1", createNotificationRouter(service, dependencies.notifications));
  if (dependencies.workflows) app.use("/api/v1", documentWorkflowRoutes(service, dependencies.workflows, dependencies.audits));
  const audioService = dependencies.documentAudio && dependencies.documents && dependencies.storage && dependencies.processingRepository
    ? new DocumentAudioService(dependencies.documentAudio, new DocumentService(dependencies.documents, dependencies.storage, dependencies.masterData, dependencies.departments, new DocumentAccessService(), env.MAX_UPLOAD_BYTES), dependencies.processingRepository, dependencies.storage, dependencies.speechProvider, { maxInputChars: env.DOCUMENT_AUDIO_MAX_INPUT_CHARS, maxSections: env.DOCUMENT_AUDIO_MAX_SECTIONS, maxVersions: env.DOCUMENT_AUDIO_MAX_VERSIONS, maxAudioBytes: env.DOCUMENT_AUDIO_MAX_BYTES, leaseMs: env.DOCUMENT_AUDIO_LEASE_MS }, dependencies.users)
    : undefined;
  if (audioService) app.use("/api/v1", createDocumentAudioRouter(service, audioService, dependencies.ttsLimit ?? env.TTS_RATE_LIMIT_PER_MINUTE));
  app.locals.stopDocumentAudio = () => audioService?.shutdown() ?? Promise.resolve();
  if (dependencies.documents && dependencies.storage) { const access = new DocumentAccessService(); const queue = dependencies.processingQueue ?? new InMemoryProcessingQueue(env.PROCESSING_CONCURRENCY); if (dependencies.processingService) queue.registerHandler((job) => dependencies.processingService!.process(job.documentId)); const accessFilterFactory = dependencies.documents instanceof MongoDocumentRepository ? (user: Parameters<typeof buildMongoReadableDocumentFilter>[1], context: Parameters<typeof buildMongoReadableDocumentFilter>[2]) => buildMongoReadableDocumentFilter(access, user, context) : undefined; const documentService = new DocumentService(dependencies.documents, dependencies.storage, dependencies.masterData, dependencies.departments, access, env.MAX_UPLOAD_BYTES, dependencies.audits, queue, dependencies.users, accessFilterFactory, dependencies.recentlyOpened, dependencies.bookmarks, audioService ? (id, actor) => audioService.prepareDocumentDeletion(id, actor) : undefined); const converter = dependencies.previewConverter ?? new LibreOfficePdfConverter({ executable: env.LIBREOFFICE_EXECUTABLE, timeoutMs: env.PREVIEW_CONVERSION_TIMEOUT_MS, maxOutputBytes: env.MAX_PREVIEW_BYTES }); const documentPreview = new DocumentPreviewService(documentService, converter); const sourceReading = new SourceDocumentReadingService(documentService, new LibreOfficeWordConverter({ executable: env.LIBREOFFICE_EXECUTABLE, timeoutMs: env.PREVIEW_CONVERSION_TIMEOUT_MS, maxOutputBytes: env.MAX_PREVIEW_BYTES }), env.MAX_PREVIEW_BYTES); app.use("/api/v1", createDocumentRouter(service, documentService, env.MAX_UPLOAD_BYTES, dependencies.processingRepository, queue, documentPreview, sourceReading)); if (dependencies.relations) { const relationService = new RelationService(dependencies.relations, documentService, dependencies.audits); app.use("/api/v1", createRelationRouter(service, relationService)); } }
  let publicShareService: PublicDocumentShareService | undefined;
  if (dependencies.documents && dependencies.processingRepository && dependencies.publicDocumentShares && dependencies.storage) {
    publicShareService = new PublicDocumentShareService(dependencies.publicDocumentShares, dependencies.documents, dependencies.processingRepository, dependencies.storage, dependencies.audits, new DocumentAccessService(), dependencies.relations, dependencies.users, audioService, dependencies.masterData, dependencies.previewConverter ?? new LibreOfficePdfConverter({ executable: env.LIBREOFFICE_EXECUTABLE, timeoutMs: env.PREVIEW_CONVERSION_TIMEOUT_MS, maxOutputBytes: env.MAX_PREVIEW_BYTES }));
    app.use("/api/v1", createPublicDocumentRouter(service, publicShareService));
  }
  if (dependencies.searchRepository && dependencies.embeddingProvider) {
    const searchService = new SearchService(dependencies.searchRepository, dependencies.embeddingProvider, { keywordCandidates: env.SEARCH_KEYWORD_CANDIDATES, vectorCandidates: env.SEARCH_VECTOR_CANDIDATES, rrfK: env.SEARCH_RRF_K, dimensions: env.EMBEDDING_DIMENSIONS, embeddingModel: env.OLLAMA_EMBEDDING_MODEL }, (event) => console.log(JSON.stringify(event)));
    app.use("/api/v1", createSearchRouter(service, searchService, dependencies.searchLimit ?? env.SEARCH_RATE_LIMIT_PER_MINUTE));
    if (dependencies.chatRepository && dependencies.ragLlmProvider) {
      const agent = env.RAG_AGENT_ENABLED ? new ReadOnlyDocumentAgent(dependencies.searchRepository, dependencies.embeddingProvider, dependencies.ragLlmProvider, { maxSteps: env.RAG_AGENT_MAX_STEPS, plannerMaxOutputTokens: dependencies.generation?.provider === "openai" ? env.OPENAI_PLANNER_MAX_OUTPUT_TOKENS : env.RAG_PLANNER_MAX_OUTPUT_TOKENS, maxOutputTokens: dependencies.generation?.maxOutputTokens ?? env.RAG_MAX_OUTPUT_TOKENS, maxToolCalls: env.RAG_AGENT_MAX_TOOL_CALLS, timeoutMs: env.RAG_AGENT_TIMEOUT_MS, maxToolResultChars: env.RAG_AGENT_MAX_TOOL_RESULT_CHARS, maxEvidence: env.RAG_AGENT_MAX_EVIDENCE, maxContextChars: env.RAG_MAX_CONTEXT_TOKENS * 4, maxAnswerChars: env.RAG_MAX_ANSWER_CHARS, llmTimeoutMs: dependencies.generation?.timeoutMs ?? env.RAG_LLM_TIMEOUT_MS, topK: env.RAG_TOP_K, keywordCandidates: env.SEARCH_KEYWORD_CANDIDATES, vectorCandidates: env.SEARCH_VECTOR_CANDIDATES, rrfK: env.SEARCH_RRF_K, dimensions: env.EMBEDDING_DIMENSIONS, embeddingModel: env.OLLAMA_EMBEDDING_MODEL, minVectorScore: env.RAG_MIN_VECTOR_SCORE }, dependencies.relations, { masterData: dependencies.masterData, users: dependencies.users }, dependencies.users) : undefined;
      const ragService = new RagService(dependencies.searchRepository, dependencies.embeddingProvider, dependencies.ragLlmProvider, dependencies.chatRepository, { semanticPlannerEnabled: plannerEnabled, plannerTimeoutMs: dependencies.planner?.timeoutMs ?? env.RAG_PLANNER_TIMEOUT_MS, plannerMaxOutputTokens: dependencies.planner?.maxOutputTokens ?? env.RAG_PLANNER_MAX_OUTPUT_TOKENS, plannerProvider: dependencies.planner?.provider, plannerModel: dependencies.planner?.model, plannerIncludeHistoryAnswers: dependencies.planner?.includeHistoryAnswers, maxOutputTokens: dependencies.generation?.maxOutputTokens ?? env.RAG_MAX_OUTPUT_TOKENS, keywordCandidates: env.SEARCH_KEYWORD_CANDIDATES, vectorCandidates: env.SEARCH_VECTOR_CANDIDATES, rrfK: env.SEARCH_RRF_K, historyMaxTurns: env.RAG_HISTORY_MAX_TURNS, historyMaxChars: env.RAG_HISTORY_MAX_CHARS, documentHistoryMaxTurns: env.RAG_DOCUMENT_HISTORY_MAX_TURNS, documentHistoryMaxChars: env.RAG_DOCUMENT_HISTORY_MAX_CHARS, topK: env.RAG_TOP_K, maxContextTokens: env.RAG_MAX_CONTEXT_TOKENS, minVectorScore: env.RAG_MIN_VECTOR_SCORE, dimensions: env.EMBEDDING_DIMENSIONS, embeddingModel: env.OLLAMA_EMBEDDING_MODEL, llmProvider: dependencies.generation?.provider ?? "ollama", llmModel: dependencies.generation?.model ?? env.OLLAMA_CHAT_MODEL, llmTimeoutMs: dependencies.generation?.timeoutMs ?? env.RAG_LLM_TIMEOUT_MS, maxConcurrentRequests: env.RAG_MAX_CONCURRENT_REQUESTS, maxAnswerChars: env.RAG_MAX_ANSWER_CHARS, circuitFailureThreshold: env.RAG_CIRCUIT_FAILURE_THRESHOLD, circuitOpenMs: env.RAG_CIRCUIT_OPEN_MS }, (event) => console.log(JSON.stringify(event)), { masterData: dependencies.masterData, users: dependencies.users, publicShares: publicShareService ? { findActiveByDocumentIds: (ids: string[]) => publicShareService!.findValidShares(ids) } : dependencies.publicDocumentShares }, agent, dependencies.planner?.llm);
      app.use("/api/v1", createRagRouter(service, ragService, dependencies.ragLimit ?? env.RAG_RATE_LIMIT_PER_MINUTE, dependencies.attachmentQuestions));
    }
  }
  if (dependencies.searchRepository && dependencies.historyRepository && dependencies.feedbackRepository && dependencies.metricsRepository) {
    const historyService = new HistoryService(dependencies.historyRepository, dependencies.feedbackRepository, dependencies.metricsRepository, dependencies.searchRepository, dependencies.audits);
    app.use("/api/v1", createHistoryRouter(service, historyService));
  }
  app.use((req, _res, next) => next(new NotFoundError(`Route ${req.method} ${req.path} not found`)));
  app.use(errorHandler);
  return app;
}

export interface AppDependencies { workflows?: DocumentWorkflows; documentAudio?: DocumentAudioRepository; notifications?: NotificationRepository }
export interface AppDependencies { attachmentQuestions?: AttachmentQuestionService }

const db = getDatabase();
const masterData = new MongoMasterDataRepository(db);
const documents = new MongoDocumentRepository(db);
const recentlyOpened = new MongoRecentlyOpenedRepository(db);
const bookmarks = new MongoDocumentBookmarkRepository(db);
const processingRepository = new MongoProcessingRepository(db);
const relations = new MongoRelationRepository(db);
const searchRepository = new MongoSearchRepository(db, env.MONGODB_VECTOR_INDEX);
const chatRepository = new MongoChatRepository(db, env.CHAT_RETENTION_DAYS);
const feedbackRepository = new MongoFeedbackRepository(db);
const metricsRepository = new MongoMetricsRepository(db);
const publicDocumentShares = new MongoPublicDocumentShareRepository(db);
const adminAuthProvider = env.ADMIN_AUTH_DRIVER === "nks"
  ? new NksAdminAuthProvider({ loginUrl: env.NKS_ACCOUNT_LOGIN_URL, profileUrl: env.NKS_ACCOUNT_PROFILE_URL, updateProfileUrl: env.NKS_ACCOUNT_UPDATE_PROFILE_URL, updatePasswordUrl: env.NKS_ACCOUNT_UPDATE_PASSWORD_URL, updateAvatarUrl: env.NKS_ACCOUNT_UPDATE_AVATAR_URL, updateCccdUrl: env.NKS_ACCOUNT_UPDATE_CCCD_URL, mediaBaseUrl: env.NKS_ACCOUNT_MEDIA_BASE_URL, timeoutMs: env.NKS_ACCOUNT_API_TIMEOUT_MS, uploadTimeoutMs: env.NKS_ACCOUNT_UPLOAD_TIMEOUT_MS, primaryIdentifier: env.NKS_ADMIN_IDENTIFIER, allowedIdentifiers: parseNksAdminIdentifiers(env.NKS_ADMIN_IDENTIFIER, env.NKS_ADMIN_IDENTIFIERS), localAdminUsername: env.NKS_LOCAL_ADMIN_USERNAME }, (event) => console.log(JSON.stringify(event)))
  : undefined;
const storageProvider = env.STORAGE_DRIVER === "google_drive"
  ? new GoogleDriveStorageProvider({
      clientId: env.GOOGLE_DRIVE_CLIENT_ID,
      clientSecret: env.GOOGLE_DRIVE_CLIENT_SECRET,
      refreshToken: env.GOOGLE_DRIVE_REFRESH_TOKEN,
      folderId: env.GOOGLE_DRIVE_FOLDER_ID,
    })
  : new LocalStorageProvider(env.STORAGE_LOCAL_ROOT);
const storage = new DefaultStorageService(storageProvider);
const processingQueue = new InMemoryProcessingQueue(env.PROCESSING_CONCURRENCY);
const { embeddings: embeddingProvider, documentEmbeddings: documentEmbeddingProvider, llm: ollamaLlm } = createOllamaProviders(env);
const generation = createGenerationProvider(env, ollamaLlm);
const ragLlmProvider = generation.llm;
const summaryGeneration = createGenerationProvider(env, ollamaLlm, "summary");
const ocrProvider = createOcrProvider(env);
const summaryGenerator = new DocumentSummaryGenerator(summaryGeneration.llm, { enabled: env.AI_SUMMARY_ENABLED, model: summaryGeneration.model, timeoutMs: summaryGeneration.timeoutMs, maxInputChars: env.AI_SUMMARY_MAX_INPUT_CHARS, maxOutputChars: env.AI_SUMMARY_MAX_OUTPUT_CHARS });
const textExtractor = new DefaultTextExtractor(
  new PdfTextExtractor(ocrProvider, { maxPages: env.OCR_MAX_PAGES, minTextCharacters: env.OCR_MIN_TEXT_CHARACTERS, prefetchPages: env.OCR_PREFETCH_PAGES }, env.PDF_TABLE_EXTRACTION_TIMEOUT_MS, (event) => console.log(JSON.stringify(event))),
  new DocxTextExtractor(),
);
const processingService = new ProcessingService(processingRepository, storage, textExtractor, documentEmbeddingProvider, { chunkSize: env.CHUNK_SIZE_WORDS, overlap: env.CHUNK_OVERLAP_WORDS, dimensions: env.EMBEDDING_DIMENSIONS, model: env.OLLAMA_EMBEDDING_MODEL, leaseMs: env.PROCESSING_STALE_MINUTES * 60_000, embeddingEnabled: env.EMBEDDING_ENABLED, batchSize: env.PROCESSING_EMBEDDING_BATCH_SIZE, maxRecoveries: env.PROCESSING_MAX_RECOVERIES, inputPrefix: env.OLLAMA_DOCUMENT_PREFIX }, new ProcessingMetrics(), (event) => console.log(JSON.stringify(event)), summaryGenerator, (id) => summaryQueue.enqueue({ documentId: id }));
const summaryService = new DocumentSummaryService(processingRepository, summaryGenerator, { leaseMs: env.PROCESSING_STALE_MINUTES * 60_000, maxRecoveries: env.PROCESSING_MAX_RECOVERIES }, (event) => console.log(JSON.stringify(event)));
const summaryQueue = new InMemoryProcessingQueue(1);
summaryQueue.registerHandler((job) => summaryService.process(job.documentId));
const speechProvider = createDocumentAudioProvider(env);
export const defaultRepositories = {
  users: new MongoUserRepository(db),
  authSessions: new MongoAuthSessionRepository(db),
  departments: new MongoDepartmentRepository(db.collection("departments")),
  audits: new MongoAuditRepository(db.collection("audit_logs")),
  masterData,
  documents,
  recentlyOpened,
  bookmarks,
  publicDocumentShares,
  documentAudio: new MongoDocumentAudioRepository(db),
  notifications: new MongoNotificationRepository(db),
  workflows: new MongoDocumentWorkflows(db, storage),
  storage,
  processingRepository,
  processingQueue,
  processingService,
  summaryService,
  summaryQueue,
  relations,
  searchRepository,
  embeddingProvider,
  chatRepository,
  historyRepository: chatRepository,
  feedbackRepository,
  metricsRepository,
  ragLlmProvider,
  attachmentQuestions: new AttachmentQuestionService(generation.llm, {
    maxFiles: env.RAG_ATTACHMENT_MAX_FILES, maxBytes: env.RAG_ATTACHMENT_MAX_BYTES, maxPdfPages: env.RAG_ATTACHMENT_MAX_PDF_PAGES,
    maxContextChars: Math.min(env.RAG_MAX_CONTEXT_TOKENS * 2, env.OLLAMA_CONTEXT_LENGTH * 2),
    maxAnswerChars: env.RAG_MAX_ANSWER_CHARS, maxOutputTokens: generation.maxOutputTokens,
    timeoutMs: generation.timeoutMs, concurrency: env.RAG_MAX_CONCURRENT_REQUESTS,
  }),
  generation,
  planner: createPlannerProvider(env, ollamaLlm),
  speechProvider,
  adminAuthProvider,
};
export default createApp(defaultRepositories);
