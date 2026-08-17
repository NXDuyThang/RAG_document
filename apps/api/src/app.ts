import cors from "cors";
import express, { Express } from "express";
import type { HealthResponse } from "@document-rag/contracts";
import { env, parseDurationSeconds } from "./config/env";
import { requestLogger } from "./common/middleware/requestLogger";
import { errorHandler } from "./common/middleware/errorHandler";
import { AppError, NotFoundError } from "./common/errors/AppError";
import { AuthService } from "./domain/auth/AuthService";
import type { AuditRepository, DepartmentRepository, UserRepository } from "./domain/auth/types";
import { createAuthRouter } from "./interfaces/http/authRoutes";
import { getDatabase } from "./infrastructure/mongodb/connection";
import { MongoAuditRepository, MongoDepartmentRepository, MongoUserRepository } from "./infrastructure/mongodb/authRepositories";

export interface AppDependencies { users: UserRepository; departments: DepartmentRepository; audits: AuditRepository; loginLimit?: number; jwtSecret?: string; jwtTtl?: string; jwtTtlSeconds?: number; bcryptRounds?: number }

export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  if (env.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(requestLogger);
  app.use(cors({ origin: (origin, callback) => callback(null, origin === undefined || origin === env.WEB_ORIGIN) }));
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
  });
  app.get("/api/v1/health", (_req, res) => { const body: HealthResponse = { status: "ok", timestamp: new Date().toISOString() }; res.json(body); });
  app.use("/api/v1", createAuthRouter(service, dependencies.loginLimit ?? env.LOGIN_RATE_LIMIT_PER_15_MINUTES));
  app.use((req, _res, next) => next(new NotFoundError(`Route ${req.method} ${req.path} not found`)));
  app.use(errorHandler);
  return app;
}

const db = getDatabase();
export const defaultRepositories = {
  users: new MongoUserRepository(db),
  departments: new MongoDepartmentRepository(db.collection("departments")),
  audits: new MongoAuditRepository(db.collection("audit_logs")),
};
export default createApp(defaultRepositories);
