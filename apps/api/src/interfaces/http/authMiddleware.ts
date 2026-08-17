import { NextFunction, Request, RequestHandler, Response } from "express";
import { UnauthenticatedError } from "../../common/errors/httpErrors";
import type { UserRecord } from "../../domain/auth/types";
import { AuthService } from "../../domain/auth/AuthService";

declare global {
  // Express request fields are extended for authenticated routes.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { currentUser?: UserRecord } }
}

export function authenticate(service: AuthService): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const authorization = req.header("authorization");
      if (!authorization?.startsWith("Bearer ")) throw new UnauthenticatedError();
      req.currentUser = await service.authenticate(authorization.slice(7));
      next();
    } catch (error) { next(error); }
  };
}

export function requireAdmin(service: AuthService): RequestHandler {
  return (req, _res, next) => { try { if (!req.currentUser) throw new UnauthenticatedError(); service.requireAdmin(req.currentUser); next(); } catch (error) { next(error); } };
}
