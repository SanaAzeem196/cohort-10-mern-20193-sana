import { expect } from "chai";
import express from "express";
import { execFileSync } from "node:child_process";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { errorHandler } from "../src/middleware/errorHandler.ts";

describe("API foundation", (): void => {
  const app = createApp("http://localhost:5173", {
    secret: "test-secret-not-used-for-health",
    expiresInSeconds: 3600,
    rememberExpiresInSeconds: 2592000,
    secureCookies: false
  });

  it("returns a health response", async (): Promise<void> => {
    const response = await request(app).get("/api/health");
    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal({ success: true, data: { status: "ok" } });
  });

  it("returns the error envelope for unknown routes", async (): Promise<void> => {
    const response = await request(app).get("/api/missing");
    expect(response.status).to.equal(404);
    expect(response.body).to.deep.equal({
      success: false,
      error: { message: "Route not found", code: "NOT_FOUND" }
    });
  });

  it("reports malformed JSON without exposing internals", async (): Promise<void> => {
    const response = await request(app)
      .post("/api/missing")
      .set("Content-Type", "application/json")
      .send('{"broken":');
    expect(response.status).to.equal(400);
    expect(response.body).to.deep.equal({
      success: false,
      error: { message: "Invalid JSON body", code: "INVALID_JSON" }
    });
  });

  it("rejects oversized JSON bodies", async (): Promise<void> => {
    const response = await request(app)
      .post("/api/missing")
      .send({ content: "a".repeat(1024 * 1024) });
    expect(response.status).to.equal(413);
    expect(response.body.error.code).to.equal("BODY_TOO_LARGE");
  });

  for (const [header, value] of [
    ["Content-Type", "application/json; charset=iso-8859-1"],
    ["Content-Encoding", "unsupported"]
  ] as const) {
    it(`rejects unsupported ${header}`, async (): Promise<void> => {
      const response = await request(app)
        .post("/api/missing")
        .set("Content-Type", "application/json")
        .set(header, value)
        .send('{"test":true}');
      expect(response.status).to.equal(415);
      expect(response.body).to.deep.equal({
        success: false,
        error: { message: "Unsupported charset or content encoding", code: "UNSUPPORTED_MEDIA_TYPE" }
      });
    });
  }

  it("returns a safe 500 response for unexpected errors", async (): Promise<void> => {
    const failingApp = express();
    failingApp.get("/", (_req, _res, next): void => {
      next(new Error("private details"));
    });
    failingApp.use(errorHandler);
    const response = await request(failingApp).get("/");
    expect(response.status).to.equal(500);
    expect(response.body).to.deep.equal({
      success: false,
      error: { message: "Internal server error", code: "INTERNAL_SERVER_ERROR" }
    });
  });

  it("omits request data and unexpected error details from logs", (): void => {
    const script = `
        import express from "express";
        import mongoose from "mongoose";
        import request from "supertest";
        import { createApp } from "./src/app.ts";
        import { errorHandler } from "./src/middleware/errorHandler.ts";

        const app = createApp("http://localhost:5173", {
          secret: "test-secret", expiresInSeconds: 3600,
          rememberExpiresInSeconds: 3600, secureCookies: false
        });
        await request(app).get("/api/health?q=private-query")
          .set("Authorization", "Bearer private-token")
          .set("Cookie", "session=private-cookie")
          .set("X-Custom-Header", "private-header");
        await request(app).get("/private-path");
        await request(app).post("/api/missing").send({ value: "private-body" });

        const failingApp = express();
        failingApp.get("/", (req, _res, next) => {
          req.id = 17;
          next(new Error("private-error"));
        });
        failingApp.get("/network", (_req, _res, next) => {
          next(new mongoose.mongo.MongoNetworkError("private-network-error"));
        });
        failingApp.use(errorHandler);
        await request(failingApp).get("/");
        await request(failingApp).get("/network");
    `;
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8"
    });

    for (const secret of [
      "private-query", "private-token", "private-cookie", "private-header",
      "private-path", "private-body", "private-error", "private-network-error"
    ]) {
      expect(output).not.to.include(secret);
    }
    expect(output).to.include("HTTP request completed");
    expect(output).to.include('"statusCode":200');
    expect(output).to.include('"code":"INTERNAL_SERVER_ERROR"');
    expect(output).to.include('"requestId":17');
    expect(output).to.include('"code":"DATABASE_UNAVAILABLE"');
  }).timeout(10000);
});
