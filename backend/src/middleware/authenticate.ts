import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import type { AuthConfig } from "../config/auth.ts";
import { findAuthUser } from "../services/authService.ts";
import { AppError } from "../utils/AppError.ts";

export const authCookieName = "notes_token";

export function authenticate(config: AuthConfig): RequestHandler {
  return async (req, _res, next): Promise<void> => {
    try {
      const cookies: unknown = req.cookies;
      const token: unknown = cookies && typeof cookies === "object" && authCookieName in cookies
        ? cookies[authCookieName]
        : undefined;
      if (typeof token !== "string") {
        throw new AppError("Authentication required", 401, "UNAUTHORIZED");
      }

      let payload: string | jwt.JwtPayload;
      try {
        payload = jwt.verify(token, config.secret, {
          algorithms: ["HS256"],
          maxAge: Math.max(config.expiresInSeconds, config.rememberExpiresInSeconds)
        });
      } catch (error: unknown) {
        if (error instanceof jwt.JsonWebTokenError) {
          throw new AppError("Authentication required", 401, "UNAUTHORIZED");
        }
        throw error;
      }

      if (
        typeof payload === "string" ||
        typeof payload.exp !== "number" ||
        typeof payload.iat !== "number" ||
        (payload.rememberMe !== undefined && payload.rememberMe !== true) ||
        payload.iat > Math.floor(Date.now() / 1000) ||
        Math.floor(Date.now() / 1000) >= payload.iat + (
          payload.rememberMe === true ? config.rememberExpiresInSeconds : config.expiresInSeconds
        ) ||
        !payload.sub ||
        !mongoose.isObjectIdOrHexString(payload.sub)
      ) {
        throw new AppError("Authentication required", 401, "UNAUTHORIZED");
      }
      const user = await findAuthUser(payload.sub);
      if (!user) {
        throw new AppError("Authentication required", 401, "UNAUTHORIZED");
      }
      req.user = user;
      next();
    } catch (error: unknown) {
      next(error);
    }
  };
}
