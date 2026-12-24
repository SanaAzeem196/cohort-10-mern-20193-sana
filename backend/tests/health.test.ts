import { expect } from "chai";
import express from "express";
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
});
