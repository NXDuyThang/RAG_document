import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { SESSION_IDLE_TIMEOUT_MS } from "@document-rag/contracts";
import type { LoginResponse, SessionActivityResponse } from "@document-rag/contracts";
import { AuthService, CreateUserInput, UpdateUserInput } from "../../domain/auth/AuthService";
import { toAccountProfile, toUserDto, UserListFilter } from "../../domain/auth/types";
import { getRequestId } from "../../common/middleware/requestLogger";
import { AppError, NotFoundError } from "../../common/errors/AppError";
import { TooManyRequestsError, UnauthenticatedError } from "../../common/errors/httpErrors";
import { authenticate, requireAdmin } from "./authMiddleware";
import { schemas, validate } from "./validation";
import type { ExternalCccdUpdate, ExternalProfileUpdate } from "../../domain/auth/types";

function profileError(error: unknown): unknown {
  return error instanceof UnauthenticatedError ? new AppError(409, "NKS_SESSION_EXPIRED", error.message) : error;
}

export function createAuthRouter(service: AuthService, loginLimit: number): Router {
  const router = Router();
  const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: loginLimit, standardHeaders: true, legacyHeaders: false, handler: (_req, _res, next) => next(new TooManyRequestsError()) });
  router.post("/auth/login", loginLimiter, validate("body", schemas.login), async (req, res, next) => {
    try {
      const input = req.validated as { username: string; password: string };
      const result = await service.login(input.username, input.password, getRequestId(req));
      const response: LoginResponse = { data: { access_token: result.token, token_type: "Bearer", expires_in: result.expiresIn, user: toUserDto(result.user), account_profile: toAccountProfile(result.externalProfile, result.user) } };
      res.setHeader("Cache-Control", "no-store").json(response);
    } catch (error) { next(error); }
  });
  router.get("/auth/me", authenticate(service), (req, res, next) => { if (!req.currentUser) return next(new UnauthenticatedError()); res.json({ data: toUserDto(req.currentUser) }); });
  const sessionActivity = z.strictObject({ activity_age_ms: z.number().int().min(0).max(SESSION_IDLE_TIMEOUT_MS - 1) });
  router.post("/auth/session/activity", validate("query", schemas.emptyQuery), validate("body", sessionActivity), async (req, res, next) => {
    try {
      const authorization = req.header("authorization");
      if (!authorization?.startsWith("Bearer ")) throw new UnauthenticatedError();
      const { activity_age_ms } = req.validated as z.infer<typeof sessionActivity>;
      const renewed = await service.recordActivity(authorization.slice(7), activity_age_ms);
      res.setHeader("Cache-Control", "no-store");
      if (renewed) { const response: SessionActivityResponse = { data: renewed }; res.json(response); }
      else res.status(204).send();
    } catch (error) { next(error); }
  });
  router.post("/auth/session/logout", validate("query", schemas.emptyQuery), validate("body", schemas.emptyQuery.optional()), async (req, res, next) => {
    try {
      const authorization = req.header("authorization");
      if (!authorization?.startsWith("Bearer ")) throw new UnauthenticatedError();
      await service.logout(authorization.slice(7));
      res.setHeader("Cache-Control", "no-store").status(204).send();
    } catch (error) { next(error); }
  });
  router.get("/auth/profile", authenticate(service), async (req, res, next) => {
    try { const profile = await service.getNksProfile(req.currentUser!); res.json({ data: toAccountProfile(profile, req.currentUser!, true) }); } catch (error) { next(profileError(error)); }
  });
  router.patch("/auth/profile", authenticate(service), validate("body", schemas.nksProfileUpdate), async (req, res, next) => {
    try { const profile = await service.updateNksProfile(req.currentUser!, req.validated as ExternalProfileUpdate, getRequestId(req)); res.json({ data: toAccountProfile(profile, req.currentUser!, true) }); } catch (error) { next(profileError(error)); }
  });
  router.patch("/auth/profile/password", authenticate(service), validate("body", schemas.nksPasswordUpdate), async (req, res, next) => {
    try { const input = req.validated as { old_password: string; password: string }; await service.updateNksPassword(req.currentUser!, input.old_password, input.password, getRequestId(req)); res.status(204).send(); } catch (error) { next(profileError(error)); }
  });
  router.patch("/auth/profile/avatar", authenticate(service), validate("body", schemas.nksAvatarUpdate), async (req, res, next) => {
    try { const { avatar } = req.validated as { avatar: string }; const profile = await service.updateNksAvatar(req.currentUser!, avatar, getRequestId(req)); res.json({ data: toAccountProfile(profile, req.currentUser!, true) }); } catch (error) { next(profileError(error)); }
  });
  router.patch("/auth/profile/cccd", authenticate(service), validate("body", schemas.nksCccdUpdate), async (req, res, next) => {
    try { const profile = await service.updateNksCccd(req.currentUser!, req.validated as ExternalCccdUpdate, getRequestId(req)); res.json({ data: toAccountProfile(profile, req.currentUser!, true) }); } catch (error) { next(profileError(error)); }
  });

  const admin = [authenticate(service), requireAdmin(service)];
  router.get("/users", ...admin, validate("query", schemas.listUsers), async (req, res, next) => {
    try { const filter = req.validated as UserListFilter; const result = await service.listUsers(filter); res.json({ data: result.users.map(toUserDto), meta: { page: filter.page, limit: filter.limit, total: result.total, total_pages: Math.ceil(result.total / filter.limit) } }); } catch (error) { next(error); }
  });
  router.post("/users", ...admin, validate("body", schemas.createUser), async (req, res, next) => {
    try { const user = await service.createUser(req.validated as CreateUserInput, req.currentUser!, getRequestId(req)); res.status(201).json({ data: toUserDto(user) }); } catch (error) { next(error); }
  });
  const bulkLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, keyGenerator: req => req.currentUser!.id, handler: (_req, _res, next) => next(new TooManyRequestsError("Quá nhiều yêu cầu tạo tài khoản hàng loạt")) });
  router.post("/users/bulk", ...admin, bulkLimiter, validate("query", schemas.emptyQuery), validate("body", schemas.bulkCreateUsers), async (req, res, next) => {
    try { const { users } = req.validated as { users: CreateUserInput[] }; res.setHeader("Cache-Control", "private, no-store").json({ data: await service.createUsersBulk(users, req.currentUser!, getRequestId(req)) }); } catch (error) { next(error); }
  });
  router.get("/users/:userId", ...admin, validate("params", schemas.userId), async (req, res, next) => {
    try { const { userId } = req.validated as { userId: string }; const user = await service.findUser(userId); if (!user) throw new NotFoundError("Không tìm thấy người dùng"); res.json({ data: toUserDto(user) }); } catch (error) { next(error); }
  });
  router.patch("/users/:userId", ...admin, validate("params", schemas.userId), (req, _res, next) => { req.params = req.validated as { userId: string }; next(); }, validate("body", schemas.updateUser), async (req, res, next) => {
    try { const user = await service.updateUser(req.params.userId!, req.validated as UpdateUserInput, req.currentUser!, getRequestId(req)); res.json({ data: toUserDto(user) }); } catch (error) { next(error); }
  });
  router.patch("/users/:userId/status", ...admin, validate("params", schemas.userId), (req, _res, next) => { req.params = req.validated as { userId: string }; next(); }, validate("body", schemas.status), async (req, res, next) => {
    try { const { status } = req.validated as { status: "ACTIVE" | "LOCKED" }; const user = await service.changeStatus(req.params.userId!, status, req.currentUser!, getRequestId(req)); res.json({ data: toUserDto(user) }); } catch (error) { next(error); }
  });
  return router;
}
