import { randomBytes } from "node:crypto";
import { mock } from "node:test";
import bcrypt from "bcryptjs";
import { expect } from "chai";
import type { Express } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { User } from "../src/models/User.ts";
import { Category } from "../src/models/Category.ts";
import { findAuthUser, loginUser, registerUser } from "../src/services/authService.ts";
import { testDatabase } from "./setup.ts";

describe("Authentication endpoints", function (this: Mocha.Suite): void {
  this.timeout(120000);
  const config = {
    secret: randomBytes(32).toString("hex"),
    expiresInSeconds: 3600,
    rememberExpiresInSeconds: 2592000,
    secureCookies: false
  };
  let app: Express;
  const credentials = { email: `auth-${randomBytes(12).toString("hex")}@example.invalid`, password: "example password" };
  const unknownEmail = `unknown-${randomBytes(12).toString("hex")}@example.invalid`;

  async function cleanupTestUser(): Promise<void> {
    const users = await User.find({ email: credentials.email }).select("_id");
    const ids = users.map((user): mongoose.Types.ObjectId => user._id);
    if (ids.length > 0) {
      await Category.deleteMany({ user: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
  }

  async function registerAccount(): Promise<void> {
    const response = await request(app).post("/api/auth/register").send({ name: "Example", ...credentials, acceptTerms: true });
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
      await Promise.all([User.init(), Category.init()]);
    } catch {
      await mongoose.disconnect();
      throw new Error("Cannot initialize the test user collection; check Atlas permissions and indexes");
    }
  });

  beforeEach(async (): Promise<void> => {
    await cleanupTestUser();
    app = createApp("http://localhost:5173", config);
  });

  afterEach(async (): Promise<void> => {
    if (mongoose.connection.readyState === 1) {
      await cleanupTestUser();
    }
  });

  after(async (): Promise<void> => {
    await mongoose.disconnect();
  });

  it("registers, stores a hash, identifies the user, and clears the cookie on logout", async (): Promise<void> => {
    const agent = request.agent(app);
    const registered = await agent.post("/api/auth/register").send({
      name: "Example", email: credentials.email.toUpperCase(), password: credentials.password, acceptTerms: true
    });
    expect(registered.status).to.equal(201);
    expect(registered.body.data).to.include({ name: "Example", email: credentials.email });
    expect(registered.body.data).not.to.have.property("password");
    const cookie = registered.headers["set-cookie"];
    expect(cookie).to.be.an("array");
    expect(cookie[0]).to.include("HttpOnly").and.include("SameSite=Lax").and.include("Path=/");
    expect(cookie[0]).not.to.include("Max-Age=").and.not.to.include("Expires=");
    const user = await User.findOne({ email: credentials.email }).select("+password");
    if (!user) {
      throw new Error("Registered user was not persisted");
    }
    expect(await bcrypt.compare("example password", user.password)).to.equal(true);
    expect(user.password).not.to.equal("example password");
    if (!user.termsAcceptedAt) {
      throw new Error("Terms acceptance was not recorded");
    }
    expect(Date.now() - user.termsAcceptedAt.getTime()).to.be.within(0, 10000);
    expect((await Category.find({ user: user._id })).map((category) => category.name).sort())
      .to.deep.equal(["Ideas", "Personal", "Study", "Work"]);
    expect((await agent.get("/api/auth/me")).body.data).to.deep.equal(registered.body.data);
    const logout = await agent.post("/api/auth/logout");
    expect(logout.status).to.equal(200);
    expect(logout.headers["set-cookie"][0]).to.include("HttpOnly").and.include("SameSite=Lax");
    expect(logout.headers["set-cookie"][0]).to.include("Expires=Thu, 01 Jan 1970");
    expect((await agent.get("/api/auth/me")).status).to.equal(401);
  });

  it("rejects registration unless terms are explicitly accepted", async (): Promise<void> => {
    const body = { name: "Example", ...credentials };
    for (const input of [body, { ...body, acceptTerms: false }, { ...body, acceptTerms: "true" }]) {
      const response = await request(app).post("/api/auth/register").send(input);
      expect(response.status).to.equal(400);
    }
    expect(await User.countDocuments({ email: credentials.email })).to.equal(0);
  });

  it("issues matching session and remembered JWT and cookie lifetimes", async (): Promise<void> => {
    await registerAccount();
    for (const rememberMe of [undefined, false, true]) {
      const response = await request(app).post("/api/auth/login").send({ ...credentials, rememberMe });
      expect(response.status).to.equal(200);
      const cookie: string = response.headers["set-cookie"][0];
      const encoded = cookie.split(";")[0]?.split("=")[1];
      if (!encoded) {
        throw new Error("Authentication cookie was not set");
      }
      const payload = jwt.verify(decodeURIComponent(encoded), config.secret);
      if (typeof payload === "string" || typeof payload.exp !== "number" || typeof payload.iat !== "number") {
        throw new Error("Authentication token has invalid timestamps");
      }
      if (rememberMe) {
        expect(cookie).to.include("Max-Age=2592000");
        expect(payload.exp - payload.iat).to.equal(config.rememberExpiresInSeconds);
        expect(payload.rememberMe).to.equal(true);
      } else {
        expect(cookie).not.to.include("Max-Age=").and.not.to.include("Expires=");
        expect(payload.exp - payload.iat).to.equal(config.expiresInSeconds);
        expect(payload.rememberMe).to.equal(undefined);
      }
      expect((await request(app).get("/api/auth/me").set("Cookie", cookie.split(";")[0])).status).to.equal(200);
    }
    const invalid = await request(app).post("/api/auth/login").send({ ...credentials, rememberMe: "true" });
    expect(invalid.status).to.equal(400);
  });

  it("keeps the normal age limit for older session tokens while accepting remembered tokens", async (): Promise<void> => {
    await registerAccount();
    const user = await User.findOne({ email: credentials.email });
    if (!user) {
      throw new Error("Registered user was not found");
    }
    const iat = Math.floor(Date.now() / 1000) - 7200;
    const session = jwt.sign({ iat }, config.secret, {
      subject: user.id, algorithm: "HS256", expiresIn: config.rememberExpiresInSeconds
    });
    const remembered = jwt.sign({ iat, rememberMe: true }, config.secret, {
      subject: user.id, algorithm: "HS256", expiresIn: config.rememberExpiresInSeconds
    });
    expect((await request(app).get("/api/auth/me").set("Cookie", `notes_token=${session}`)).status).to.equal(401);
    expect((await request(app).get("/api/auth/me").set("Cookie", `notes_token=${remembered}`)).status).to.equal(200);
  });

  it("handles duplicate accounts and returns the same error for incorrect or unknown credentials", async (): Promise<void> => {
    await registerAccount();
    const duplicate = await request(app).post("/api/auth/register").send({
      name: "Example", ...credentials, email: credentials.email.toUpperCase(), acceptTerms: true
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
    expect((await agent.post("/api/auth/register").send({ name: "Example", ...credentials, acceptTerms: true })).status).to.equal(201);
    await cleanupTestUser();
    expect((await agent.get("/api/auth/me")).status).to.equal(401);
    expect((await agent.post("/api/auth/logout")).status).to.equal(401);
  });

  it("enforces email uniqueness during concurrent registrations", async (): Promise<void> => {
    const responses = await Promise.all([
      request(app).post("/api/auth/register").send({ name: "Example", ...credentials, acceptTerms: true }),
      request(app).post("/api/auth/register").send({ name: "Example", ...credentials, email: credentials.email.toUpperCase(), acceptTerms: true })
    ]);
    expect(responses.map((response) => response.status).sort()).to.deep.equal([201, 409]);
    expect(await User.countDocuments({ email: credentials.email })).to.equal(1);
  });

  it("returns public users from the service and excludes passwords from default database queries", async (): Promise<void> => {
    const registered = await registerUser({ name: "Example", ...credentials, acceptTerms: true });
    expect(registered).to.have.keys("id", "name", "email", "phone", "location", "avatar", "createdAt", "settings");
    expect(registered).not.to.have.property("password");
    const found = await User.findById(registered.id);
    if (!found) {
      throw new Error("Registered user was not persisted");
    }
    expect(found.password).to.equal(undefined);
    expect(await loginUser(credentials)).to.deep.equal(registered);
    expect(await findAuthUser(registered.id)).to.deep.equal(registered);
    await cleanupTestUser();
    expect(await findAuthUser(registered.id)).to.equal(null);
  });

  it("creates defaults for existing users only when they have no categories", async (): Promise<void> => {
    const registered = await registerUser({ name: "Example", ...credentials, acceptTerms: true });
    const id = new mongoose.Types.ObjectId(registered.id);
    await Category.deleteMany({ user: id });
    await loginUser(credentials);
    expect(await Category.countDocuments({ user: id })).to.equal(4);
    await Category.deleteMany({ user: id });
    await Promise.all([findAuthUser(registered.id), findAuthUser(registered.id)]);
    expect((await Category.find({ user: id })).map((category) => category.name).sort())
      .to.deep.equal(["Ideas", "Personal", "Study", "Work"]);
    await Category.deleteMany({ user: id, name: { $ne: "Personal" } });
    await findAuthUser(registered.id);
    expect((await Category.find({ user: id })).map((category) => category.name)).to.deep.equal(["Personal"]);
  });

  it("rolls back registration when default categories cannot be created", async (): Promise<void> => {
    const insert = mock.method(Category, "insertMany", async (): Promise<never> => {
      throw new Error("Category creation failed");
    });
    try {
      const failed = await request(app).post("/api/auth/register").send({
        name: "Example", ...credentials, acceptTerms: true
      });
      expect(failed.status).to.equal(500);
      expect(await User.countDocuments({ email: credentials.email })).to.equal(0);
    } finally {
      insert.mock.restore();
    }
    await registerAccount();
  });

  it("enforces case-insensitive category uniqueness per user", async (): Promise<void> => {
    const registered = await registerUser({ name: "Example", ...credentials, acceptTerms: true });
    const id = new mongoose.Types.ObjectId(registered.id);
    let duplicateError: unknown;
    try {
      await Category.create({ user: id, name: "  pErSoNaL  ", color: "#2C533E" });
    } catch (error: unknown) {
      duplicateError = error;
    }
    expect(duplicateError).to.be.instanceOf(mongoose.mongo.MongoServerError);
    expect((duplicateError as mongoose.mongo.MongoServerError).code).to.equal(11000);
  });

  it("rejects malformed input and a different browser origin", async (): Promise<void> => {
    const invalid = await request(app).post("/api/auth/login").send({ email: { $ne: null }, password: "password" });
    expect(invalid.status).to.equal(400);
    expect(invalid.body.error.code).to.equal("VALIDATION_ERROR");
    const invalidRegistration = await request(app).post("/api/auth/register").send({
      name: "Example", ...credentials, acceptTerms: true, role: "admin"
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
      .to.include({ expiresInSeconds: 86400, rememberExpiresInSeconds: 2592000, secureCookies: true });
    expect(readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "1d", JWT_REMEMBER_EXPIRES_IN: "45d" }))
      .to.include({ rememberExpiresInSeconds: 3888000 });
    expect(() => readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "1d", JWT_REMEMBER_EXPIRES_IN: "0d" })).to.throw();
    expect(() => readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "1d", JWT_REMEMBER_EXPIRES_IN: "" })).to.throw();
    expect(() => readAuthConfig({ JWT_SECRET: "short", JWT_EXPIRES_IN: "1d" })).to.throw();
    expect(() => readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "8d" })).to.throw();
    expect(() => readAuthConfig({ JWT_SECRET, JWT_EXPIRES_IN: "1d", NODE_ENV: "Production" })).to.throw();
  });
});
