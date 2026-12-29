import type { CookieOptions, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import type { AuthConfig } from "../config/auth.ts";
import { authCookieName } from "../middleware/authenticate.ts";
import { loginUser, registerUser } from "../services/authService.ts";
import type { AuthUser } from "../types/auth.ts";
import { AppError } from "../utils/AppError.ts";
import { loginSchema, registerSchema } from "../validation/authSchemas.ts";
import { logger } from "../utils/logger.ts";

function cookieOptions(config: AuthConfig): CookieOptions {
  return { httpOnly: true, secure: config.secureCookies, sameSite: "lax", path: "/" };
}

function signIn(res: Parameters<RequestHandler>[1], user: AuthUser, config: AuthConfig, rememberMe: boolean): void {
  const expiresIn = rememberMe ? config.rememberExpiresInSeconds : config.expiresInSeconds;
  const token = jwt.sign(rememberMe ? { rememberMe: true } : {}, config.secret, {
    algorithm: "HS256",
    subject: user.id,
    expiresIn
  });
  const options = cookieOptions(config);
  if (rememberMe) {
    options.maxAge = expiresIn * 1000;
  }
  res.cookie(authCookieName, token, options);
}

export function register(config: AuthConfig): RequestHandler {
  return async (req, res, next): Promise<void> => {
    try {
      const result = registerSchema.safeParse(req.body);
      if (!result.success) {
        throw new AppError("Invalid registration data", 400, "VALIDATION_ERROR");
      }
      const user = await registerUser(result.data);
      signIn(res, user, config, false);
      res.status(201).json({ success: true, data: user });
    } catch (error: unknown) {
      next(error);
    }
  };
}

export function login(config: AuthConfig): RequestHandler {
  return async (req, res, next): Promise<void> => {
    try {
      const result = loginSchema.safeParse(req.body);
      if (!result.success) {
        throw new AppError("Invalid login data", 400, "VALIDATION_ERROR");
      }
      const user = await loginUser(result.data);
      signIn(res, user, config, result.data.rememberMe === true);
      res.status(200).json({ success: true, data: user });
    } catch (error: unknown) {
      next(error);
    }
  };
}

export function logout(config: AuthConfig): RequestHandler {
  return (_req, res): void => {
    res.clearCookie(authCookieName, cookieOptions(config));
    logger.info("User logged out");
    res.status(200).json({ success: true, data: { message: "Logged out" } });
  };
}

export const me: RequestHandler = (req, res, next): void => {
  if (!req.user) {
    next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    return;
  }
  res.status(200).json({ success: true, data: req.user });
};
