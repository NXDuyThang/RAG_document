import cors from "cors";
import express, { Express } from "express";
import type { HealthResponse } from "@document-rag/contracts";
import { env, parseDurationSeconds, parseNksAdminIdentifiers } from "./config/env";
import { requestLogger } from "./common/middleware/requestLogger";
import { errorHandler } from "./common/middleware/errorHandler";
import { AppError, NotFoundError } from "./common/errors/AppError";
import { AuthService } from "./domain/auth/AuthService";
import type { AdminAuthProvider, AuditRepository, DepartmentRepository, UserRepository } from "./domain/auth/types";
import { createAuthRouter } from "./interfaces/http/authRoutes";
import { getDatabase } from "./infrastructure/mongodb/connection";
import { MongoAuditRepository, MongoDepartmentRepository, MongoUserRepository } from "./infrastructure/mongodb/authRepositories";
import type { MasterDataRepository } from "./domain/masterData/types";
import { MasterDataService } from "./domain/masterData/MasterDataService";
import { createMasterDataRouter } from "./interfaces/http/masterDataRoutes";
import { MongoMasterDataRepository } from "./infrastructure/mongodb/masterDataRepository";
import type { DocumentRepository } from "./domain/documents/types";
import { DocumentService } from "./domain/documents/DocumentService";
import { DocumentAccessService } from "./domain/access/DocumentAccessService";
import { createDocumentRouter } from "./interfaces/http/documentRoutes";
import { MongoDocumentRepository } from "./infrastructure/mongodb/documentRepository";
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
import { OllamaEmbeddingProvider } from "./infrastructure/ollama/EmbeddingProvider";
import { OllamaOcrProvider } from "./infrastructure/ollama/OcrProvider";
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
import { DocumentPreviewService, LibreOfficePdfConverter, type PdfRenditionConverter } from "./domain/documents/DocumentPreviewService";

export interface AppDependencies { users: UserRepository; departments: DepartmentRepository; audits: AuditRepository; masterData: MasterDataRepository; documents?: DocumentRepository; storage?: StorageService; processingQueue?: ProcessingQueue; processingService?: ProcessingService; processingRepository?: import("./domain/processing/types").ProcessingRepository; relations?: RelationRepository; searchRepository?: SearchRepository; embeddingProvider?: import("./infrastructure/ollama/EmbeddingProvider").EmbeddingProvider; adminAuthProvider?: AdminAuthProvider; previewConverter?: PdfRenditionConverter; loginLimit?: number; searchLimit?: number; jwtSecret?: string; jwtTtl?: string; jwtTtlSeconds?: number; bcryptRounds?: number }

export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  if (env.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(requestLogger);
  app.use(cors({ origin: (origin, callback) => {
    const isAllowed = origin === undefined || origin === env.WEB_ORIGIN || (origin && origin.endsWith(".vercel.app"));
    callback(null, isAllowed);
  } }));
  app.use(express.json({ limit: "1mb" }));
  app.use((req, _res, next) => {
    const acceptsPassword = (req.method === "POST" && req.path === "/api/v1/auth/login") || (req.method === "POST" && req.path === "/api/v1/users") || (req.method === "PATCH" && /^\/api\/v1\/users\/[^/]+$/.test(req.path) && typeof req.body === "object" && req.body !== null && "password" in req.body);
    if (env.NODE_ENV === "production" && acceptsPassword && !req.secure) return next(new AppError(400, "HTTPS_REQUIRED", "HTTPS is required"));
    next();
  });
  const service = new AuthService(dependencies.users, dependencies.departments, dependencies.audits, {
    jwtSecret: dependencies.jwtSecret ?? env.JWT_ACCESS_SECRET,
    jwtTtl: dependencies.jwtTtl ?? env.JWT_ACCESS_TTL,
    jwtTtlSeconds: dependencies.jwtTtlSeconds ?? parseDurationSeconds(env.JWT_ACCESS_TTL),
    bcryptRounds: dependencies.bcryptRounds ?? env.BCRYPT_ROUNDS,
  }, dependencies.adminAuthProvider);
  app.get("/api/v1/health", (_req, res) => { const body: HealthResponse = { status: "ok", timestamp: new Date().toISOString() }; res.json(body); });
  app.use("/api/v1", createAuthRouter(service, dependencies.loginLimit ?? env.LOGIN_RATE_LIMIT_PER_15_MINUTES));
  app.use("/api/v1", createMasterDataRouter(service, new MasterDataService(dependencies.masterData)));
  if (dependencies.documents && dependencies.storage) { const access = new DocumentAccessService(); const queue = dependencies.processingQueue ?? new InMemoryProcessingQueue(); if (dependencies.processingService) queue.registerHandler((job) => dependencies.processingService!.process(job.documentId)); const accessFilterFactory = dependencies.documents instanceof MongoDocumentRepository ? (user: Parameters<typeof buildMongoReadableDocumentFilter>[1], context: Parameters<typeof buildMongoReadableDocumentFilter>[2]) => buildMongoReadableDocumentFilter(access, user, context) : undefined; const documentService = new DocumentService(dependencies.documents, dependencies.storage, dependencies.masterData, dependencies.departments, access, env.MAX_UPLOAD_BYTES, dependencies.audits, queue, dependencies.users, accessFilterFactory); const converter = dependencies.previewConverter ?? new LibreOfficePdfConverter({ executable: env.LIBREOFFICE_EXECUTABLE, timeoutMs: env.PREVIEW_CONVERSION_TIMEOUT_MS, maxOutputBytes: env.MAX_PREVIEW_BYTES }); const documentPreview = new DocumentPreviewService(documentService, converter); app.use("/api/v1", createDocumentRouter(service, documentService, env.MAX_UPLOAD_BYTES, dependencies.processingRepository, queue, documentPreview)); if (dependencies.relations) { const relationService = new RelationService(dependencies.relations, documentService, dependencies.audits); app.use("/api/v1", createRelationRouter(service, relationService)); } }
  if (dependencies.searchRepository && dependencies.embeddingProvider) {
    const searchService = new SearchService(dependencies.searchRepository, dependencies.embeddingProvider, { keywordCandidates: env.SEARCH_KEYWORD_CANDIDATES, vectorCandidates: env.SEARCH_VECTOR_CANDIDATES, rrfK: env.SEARCH_RRF_K, dimensions: env.EMBEDDING_DIMENSIONS, embeddingModel: env.OLLAMA_EMBEDDING_MODEL }, (event) => console.log(JSON.stringify(event)));
    app.use("/api/v1", createSearchRouter(service, searchService, dependencies.searchLimit ?? env.SEARCH_RATE_LIMIT_PER_MINUTE));
  }
  app.use((req, _res, next) => next(new NotFoundError(`Route ${req.method} ${req.path} not found`)));
  app.use(errorHandler);
  return app;
}

const db = getDatabase();
const masterData = new MongoMasterDataRepository(db);
const documents = new MongoDocumentRepository(db);
const processingRepository = new MongoProcessingRepository(db);
const relations = new MongoRelationRepository(db);
const searchRepository = new MongoSearchRepository(db, env.MONGODB_VECTOR_INDEX);
const adminAuthProvider = env.ADMIN_AUTH_DRIVER === "nks"
  ? new NksAdminAuthProvider({ loginUrl: env.NKS_ACCOUNT_LOGIN_URL, timeoutMs: env.NKS_ACCOUNT_API_TIMEOUT_MS, primaryIdentifier: env.NKS_ADMIN_IDENTIFIER, allowedIdentifiers: parseNksAdminIdentifiers(env.NKS_ADMIN_IDENTIFIER, env.NKS_ADMIN_IDENTIFIERS), localAdminUsername: env.NKS_LOCAL_ADMIN_USERNAME })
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
const processingQueue = new InMemoryProcessingQueue();
const embeddingProvider = new OllamaEmbeddingProvider(env.OLLAMA_BASE_URL, env.OLLAMA_EMBEDDING_MODEL, env.OLLAMA_TIMEOUT_MS);
const ocrProvider = env.OCR_ENABLED ? new OllamaOcrProvider(env.OLLAMA_BASE_URL, env.OLLAMA_OCR_MODEL, env.OCR_TIMEOUT_MS, 2, env.OCR_MAX_IMAGE_BYTES) : undefined;
const textExtractor = new DefaultTextExtractor(
  new PdfTextExtractor(ocrProvider, { maxPages: env.OCR_MAX_PAGES, minTextCharacters: env.OCR_MIN_TEXT_CHARACTERS }),
  new DocxTextExtractor(ocrProvider, env.OCR_MAX_IMAGE_BYTES),
);
const processingService = new ProcessingService(processingRepository, storage, textExtractor, embeddingProvider, { chunkSize: env.CHUNK_SIZE_WORDS, overlap: env.CHUNK_OVERLAP_WORDS, dimensions: env.EMBEDDING_DIMENSIONS, model: env.OLLAMA_EMBEDDING_MODEL, leaseMs: env.PROCESSING_STALE_MINUTES * 60_000, embeddingEnabled: env.EMBEDDING_ENABLED }, new ProcessingMetrics(), (event) => console.log(JSON.stringify(event)));
export const defaultRepositories = {
  users: new MongoUserRepository(db),
  departments: new MongoDepartmentRepository(db.collection("departments")),
  audits: new MongoAuditRepository(db.collection("audit_logs")),
  masterData,
  documents,
  storage,
  processingRepository,
  processingQueue,
  processingService,
  relations,
  searchRepository,
  embeddingProvider,
  adminAuthProvider,
};
export default createApp(defaultRepositories);
