import type { Request } from "express";
import { AppError } from "./AppError.ts";

export function authenticatedOwnerId(req: Request): string {
  if (!req.user) {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }
  return req.user.id;
}
