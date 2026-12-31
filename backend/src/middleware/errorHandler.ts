import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { AppError } from "../utils/AppError.ts";
import { logger } from "../utils/logger.ts";

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next): void => {
  if (error instanceof AppError) {
    const responseError: { message: string; code: string; details?: readonly unknown[] } = {
      message: error.message,
      code: error.code
    };
    if (error.details) {
      responseError.details = error.details;
    }
    res.status(error.statusCode).json({ success: false, error: responseError });
    return;
  }

  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    res.status(400).json({
      success: false,
      error: { message: "Invalid JSON body", code: "INVALID_JSON" }
    });
    return;
  }

  if (error instanceof Error && "type" in error && error.type === "entity.too.large") {
    res.status(413).json({
      success: false,
      error: { message: "Request body is too large", code: "BODY_TOO_LARGE" }
    });
    return;
  }

  if (
    error instanceof Error &&
    "type" in error &&
    (error.type === "charset.unsupported" || error.type === "encoding.unsupported")
  ) {
    res.status(415).json({
      success: false,
      error: { message: "Unsupported charset or content encoding", code: "UNSUPPORTED_MEDIA_TYPE" }
    });
    return;
  }

  if (error instanceof mongoose.Error.CastError) {
    res.status(400).json({
      success: false,
      error: { message: "Invalid resource identifier", code: "INVALID_RESOURCE_ID" }
    });
    return;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((issue) => ({
      field: issue.path,
      message: issue.message
    }));
    res.status(400).json({
      success: false,
      error: { message: "Invalid database data", code: "VALIDATION_ERROR", details }
    });
    return;
  }

  if (error instanceof mongoose.mongo.MongoServerError) {
    if (error.code === 11000) {
      const keyPattern = error.keyPattern;
      let message = "Resource already exists";
      let code = "DUPLICATE_KEY";
      if (keyPattern?.email) {
        message = "Email is already registered";
        code = "EMAIL_IN_USE";
      } else if (keyPattern?.user && keyPattern?.name) {
        message = "Category name already exists";
        code = "CATEGORY_NAME_IN_USE";
      }
      res.status(409).json({
        success: false,
        error: { message, code }
      });
      return;
    }
    if (error.code === 121) {
      res.status(400).json({
        success: false,
        error: { message: "Database validation failed", code: "DATABASE_VALIDATION_ERROR" }
      });
      return;
    }
  }

  if (
    error instanceof mongoose.mongo.MongoNetworkError ||
    error instanceof mongoose.mongo.MongoServerSelectionError
  ) {
    logger.error({ requestId: req.id, code: "DATABASE_UNAVAILABLE" }, "Database unavailable");
    res.status(503).json({
      success: false,
      error: { message: "Database temporarily unavailable", code: "DATABASE_UNAVAILABLE" }
    });
    return;
  }

  logger.error({ requestId: req.id, code: "INTERNAL_SERVER_ERROR" }, "Unhandled request error");
  res.status(500).json({
    success: false,
    error: { message: "Internal server error", code: "INTERNAL_SERVER_ERROR" }
  });
};
