import { expect } from "chai";
import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { errorHandler } from "../src/middleware/errorHandler.ts";
import { AppError } from "../src/utils/AppError.ts";

function createTestApp(errorFactory: () => unknown): express.Express {
  const app = express();
  app.get("/error", (_req, _res, next): void => {
    next(errorFactory());
  });
  app.use(errorHandler);
  return app;
}

describe("Central error handler", (): void => {
  it("returns AppError details in the standard envelope", async (): Promise<void> => {
    const app = createTestApp(() => new AppError(
      "Invalid profile data",
      400,
      "VALIDATION_ERROR",
      [{ field: "name", message: "Name is required" }]
    ));

    const response = await request(app).get("/error");

    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({
      success: false,
      error: {
        message: "Invalid profile data",
        code: "VALIDATION_ERROR",
        details: [{ field: "name", message: "Name is required" }]
      }
    });
  });

  it("maps Mongoose cast errors to invalid resource identifiers", async (): Promise<void> => {
    const app = createTestApp(() => new mongoose.Error.CastError("ObjectId", "bad-id", "_id"));

    const response = await request(app).get("/error");

    expect(response.status).to.equal(400);
    expect(response.body.error.code).to.equal("INVALID_RESOURCE_ID");
  });

  it("maps Mongoose validation errors to validation details", async (): Promise<void> => {
    const validation = new mongoose.Error.ValidationError();
    validation.addError("title", new mongoose.Error.ValidatorError({
      message: "Title is required",
      path: "title",
      type: "required"
    }));
    const app = createTestApp(() => validation);

    const response = await request(app).get("/error");

    expect(response.status).to.equal(400);
    expect(response.body.error).to.include({ code: "VALIDATION_ERROR" });
    expect(response.body.error.details).to.deep.include({ field: "title", message: "Title is required" });
  });

  it("maps email duplicate keys centrally", async (): Promise<void> => {
    const duplicate = new mongoose.mongo.MongoServerError({
      message: "duplicate key",
      code: 11000,
      keyPattern: { email: 1 }
    });
    const app = createTestApp(() => duplicate);

    const response = await request(app).get("/error");

    expect(response.status).to.equal(409);
    expect(response.body.error.code).to.equal("EMAIL_IN_USE");
  });

  it("maps category duplicate keys centrally", async (): Promise<void> => {
    const duplicate = new mongoose.mongo.MongoServerError({
      message: "duplicate key",
      code: 11000,
      keyPattern: { user: 1, name: 1 }
    });
    const app = createTestApp(() => duplicate);

    const response = await request(app).get("/error");

    expect(response.status).to.equal(409);
    expect(response.body.error.code).to.equal("CATEGORY_NAME_IN_USE");
  });

  it("maps database network failures to service unavailable", async (): Promise<void> => {
    const app = createTestApp(() => new mongoose.mongo.MongoNetworkError("unavailable"));

    const response = await request(app).get("/error");

    expect(response.status).to.equal(503);
    expect(response.body.error.code).to.equal("DATABASE_UNAVAILABLE");
  });

  it("keeps unexpected errors secret-safe", async (): Promise<void> => {
    const app = createTestApp(() => new Error("secret database detail"));

    const response = await request(app).get("/error");

    expect(response.status).to.equal(500);
    expect(response.body).to.deep.equal({
      success: false,
      error: { message: "Internal server error", code: "INTERNAL_SERVER_ERROR" }
    });
  });
});
