import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { expect } from "chai";
import type { Express } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { User } from "../src/models/User.ts";
import { findAuthUser, loginUser, registerUser } from "../src/services/authService.ts";
import { testDatabase } from "./setup.ts";

describe("Authentication endpoints", function (this: Mocha.Suite): void {
  this.timeout(120000);
  const config = {
    secret: randomBytes(32).toString("hex"),
    expiresInSeconds: 3600,
    secureCookies: false
  };
  let app: Express;
  const credentials = { email: `auth-${randomBytes(12).toString("hex")}@example.invalid`, password: "example password" };
  const unknownEmail = `unknown-${randomBytes(12).toString("hex")}@example.invalid`;

  async function registerAccount(): Promise<void> {
    const response = await request(app).post("/api/auth/register").send({ name: "Example", ...credentials });
    expect(response.status).to.equal(201);
  }

  before(async (): Promise<void> => {
    try {
      await mongoose.connect(testDatabase.uri, { serverSelectionTimeoutMS: 10000 });
    } catch {
      await mongoose.disconnect();
      throw new Error("Cannot connect to the Atlas test database; check network access and database credentials");
    }
    if (mongoose.connection.name !== testDatabase.databaseName) {
      await mongoose.disconnect();
      throw new Error("Connected database does not match the configured test database");
    }
    try {
      await User.init();
    } catch {
      await mongoose.disconnect();
      throw new Error("Cannot initialize the test user collection; check Atlas permissions and indexes");
    }
  });

  beforeEach(async (): Promise<void> => {
    await User.deleteMany({ email: credentials.email });
    app = createApp("http://localhost:5173", config);
  });

  afterEach(async (): Promise<void> => {
    if (mongoose.connection.readyState === 1) {
      await User.deleteMany({ email: credentials.email });
    }
  });

  after(async (): Promise<void> => {
    await mongoose.disconnect();
  });

  it("registers, stores a hash, identifies the user, and clears the cookie on logout", async (): Promise<void> => {
    const agent = request.agent(app);
    const registered = await agent.post("/api/auth/register").send({
      name: "Example", email: credentials.email.toUpperCase(), password: credentials.password
    });
    expect(registered.status).to.equal(201);
    expect(registered.body.data).to.include({ name: "Example", email: credentials.email });
    expect(registered.body.data).not.to.have.property("password");
    const cookie = registered.headers["set-cookie"];
    expect(cookie).to.be.an("array");
    expect(cookie[0]).to.include("HttpOnly").and.include("SameSite=Lax").and.include("Path=/");
    expect(cookie[0]).to.include("Max-Age=3600");
    const user = await User.findOne({ email: credentials.email }).select("+password");
    if (!user) {
      throw new Error("Registered user was not persisted");
    }
    expect(await bcrypt.compare("example password", user.password)).to.equal(true);
    expect(user.password).not.to.equal("example password");
    expect((await agent.get("/api/auth/me")).body.data).to.deep.equal(registered.body.data);
    const logout = await agent.post("/api/auth/logout");
    expect(logout.status).to.equal(200);
    expect(logout.headers["set-cookie"][0]).to.include("HttpOnly").and.include("SameSite=Lax");
    expect(logout.headers["set-cookie"][0]).to.include("Expires=Thu, 01 Jan 1970");
    expect((await agent.get("/api/auth/me")).status).to.equal(401);
  });

  it("handles duplicate accounts and returns the same error for incorrect or unknown credentials", async (): Promise<void> => {
    await registerAccount();
    const duplicate = await request(app).post("/api/auth/register").send({
      name: "Example", ...credentials, email: credentials.email.toUpperCase()
    });
    expect(duplicate.status).to.equal(409);
    expect(duplicate.body.error.code).to.equal("EMAIL_IN_USE");
    const wrongPassword = await request(app).post("/api/auth/login").send({ ...credentials, password: "incorrect" });
    const unknownUser = await request(app).post("/api/auth/login").send({
      ...credentials, email: unknownEmail
    });
    expect(wrongPassword.status).to.equal(401);
    expect(unknownUser.status).to.equal(401);
    expect(unknownUser.body).to.deep.equal(wrongPassword.body);
    const login = await request(app).post("/api/auth/login").send({ ...credentials, email: ` ${credentials.email.toUpperCase()} ` });
    expect(login.status).to.equal(200);
    expect(login.body.data).not.to.have.property("password");
  });

  it("rejects absent, invalid, expired, and malformed authentication tokens", async (): Promise<void> => {
    await registerAccount();
    const user = await User.findOne({ email: credentials.email });
    if (!user) {
      throw new Error("Registered user was not found");
    }
    expect((await request(app).get("/api/auth/me")).status).to.equal(401);
    expect((await request(app).post("/api/auth/logout")).status).to.equal(401);
    const tokens = [
      "invalid",
      jwt.sign({}, config.secret, { subject: user.id, algorithm: "HS256" }),
      jwt.sign({}, config.secret, { subject: user.id, algorithm: "HS256", expiresIn: -1 }),
      jwt.sign({}, config.secret, { subject: "not-an-object-id", algorithm: "HS256", expiresIn: 3600 }),
      jwt.sign({}, config.secret, { subject: user.id, algorithm: "HS384", expiresIn: 3600 }),
      jwt.sign({}, randomBytes(32).toString("hex"), { subject: user.id, algorithm: "HS256", expiresIn: 3600 })
    ];
    for (const token of tokens) {
      const response = await request(app).get("/api/auth/me").set("Cookie", `notes_token=${token}`);
      expect(response.status).to.equal(401);
      expect(response.body).to.deep.equal({
        success: false, error: { message: "Authentication required", code: "UNAUTHORIZED" }
      });
    }
  });

  it("rejects a valid session when its user is deleted", async (): Promise<void> => {
    const agent = request.agent(app);
    expect((await agent.post("/api/auth/register").send({ name: "Example", ...credentials })).status).to.equal(201);
    await User.deleteOne({ email: credentials.email });
    expect((await agent.get("/api/auth/me")).status).to.equal(401);
    expect((await agent.post("/api/auth/logout")).status).to.equal(401);
  });

  it("enforces email uniqueness during concurrent registrations", async (): Promise<void> => {
    const responses = await Promise.all([
      request(app).post("/api/auth/register").send({ name: "Example", ...credentials }),
      request(app).post("/api/auth/register").send({ name: "Example", ...credentials, email: credentials.email.toUpperCase() })
    ]);
    expect(responses.map((response) => response.status).sort()).to.deep.equal([201, 409]);
    expect(await User.countDocuments({ email: credentials.email })).to.equal(1);
  });

  it("returns public users from the service and excludes passwords from default database queries", async (): Promise<void> => {
    const registered = await registerUser({ name: "Example", ...credentials });
    expect(registered).to.have.keys("id", "name", "email");
    const found = await User.findById(registered.id);
    if (!found) {
      throw new Error("Registered user was not persisted");
    }
    expect(found.password).to.equal(undefined);
    expect(await loginUser(credentials)).to.deep.equal(registered);
    expect(await findAuthUser(registered.id)).to.deep.equal(registered);
    await User.deleteOne({ _id: registered.id });
    expect(await findAuthUser(registered.id)).to.equal(null);
  });

  it("rejects malformed input and a different browser origin", async (): Promise<void> => {
    const invalid = await request(app).post("/api/auth/login").send({ email: { $ne: null }, password: "password" });
    expect(invalid.status).to.equal(400);
    expect(invalid.body.error.code).to.equal("VALIDATION_ERROR");
    const invalidRegistration = await request(app).post("/api/auth/register").send({
      name: "Example", ...credentials, role: "admin"
    });
    expect(invalidRegistration.status).to.equal(400);
    expect(await User.countDocuments({ email: credentials.email })).to.equal(0);
    const crossOrigin = await request(app).post("/api/auth/logout").set("Origin", "https://example.invalid");
    expect(crossOrigin.status).to.equal(403);
  });

  it("limits repeated auth attempts", async (): Promise<void> => {
    const limitedApp = createApp("http://localhost:5173", config);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await request(limitedApp).post("/api/auth/login").send({})).status).to.equal(400);
    }
    const response = await request(limitedApp).post("/api/auth/login").send({});
    expect(response.status).to.equal(429);
    expect(response.body.error.code).to.equal("RATE_LIMITED");
  });

  it("sets a Secure cookie in production configuration", async (): Promise<void> => {
    await registerAccount();
    const secureApp = createApp("http://localhost:5173", { ...config, secureCookies: true });
    const response = await request(secureApp).post("/api/auth/login").send({
      ...credentials
    });
    expect(response.status).to.equal(200);
    expect(response.headers["set-cookie"][0]).to.include("Secure");
  });
});

describe("Authentication configuration", (): void => {
  it("requires a sufficiently long secret and a bounded expiry", (): void => {
    const JWT_SECRET = randomBytes(32).toString("hex");
    expect(readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "1d", NODE_ENV: "production" }))
      .to.include({ expiresInSeconds: 86400, secureCookies: true });
    expect(() => readAuthConfig({ JWT_SECRET: "short", JWT_EXPIRES_IN: "1d" })).to.throw();
    expect(() => readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "8d" })).to.throw();
    expect(() => readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "1d", NODE_ENV: "Production" })).to.throw();
  });
});
