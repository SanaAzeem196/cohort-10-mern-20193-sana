import { randomBytes } from "node:crypto";
import { mock } from "node:test";
import { expect } from "chai";
import type { Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { Category } from "../src/models/Category.ts";
import { Note } from "../src/models/Note.ts";
import { User } from "../src/models/User.ts";
import { listNotifications } from "../src/services/notificationService.ts";
import { DAY_MS } from "../src/utils/trashRetention.ts";
import { testDatabase } from "./setup.ts";

describe("Notification endpoint", function (this: Mocha.Suite): void {
  this.timeout(120000);
  const config = {
    secret: randomBytes(32).toString("hex"),
    expiresInSeconds: 3600,
    rememberExpiresInSeconds: 2592000,
    secureCookies: false
  };
  const owner = {
    name: "Notification Owner", email: `notification-${randomBytes(12).toString("hex")}@example.invalid`,
    password: "example password", acceptTerms: true
  };
  const other = {
    name: "Other Owner", email: `notification-${randomBytes(12).toString("hex")}@example.invalid`,
    password: "other password", acceptTerms: true
  };
  let app: Express;

  async function cleanup(): Promise<void> {
    const users = await User.find({ email: { $in: [owner.email, other.email] } }).select("_id");
    const ids = users.map((user) => user._id);
    if (ids.length > 0) {
      await Note.deleteMany({ user: { $in: ids } });
      await Category.deleteMany({ user: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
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
    await Promise.all([User.init(), Note.init(), Category.init()]);
  });
  beforeEach(async (): Promise<void> => {
    await cleanup();
    app = createApp("http://localhost:5173", config);
  });
  afterEach(async (): Promise<void> => {
    mock.restoreAll();
    if (mongoose.connection.readyState === 1) await cleanup();
  });
  after(async (): Promise<void> => {
    await mongoose.disconnect();
  });

  it("requires authentication and returns an empty result for a new user", async (): Promise<void> => {
    expect((await request(app).get("/api/notifications")).status).to.equal(401);
    const agent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    const response = await agent.get("/api/notifications");
    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal({ success: true, data: { notifications: [], count: 0 } });
  });

  it("returns only the caller's upcoming trashed notes and reflects restoration without read state", async (): Promise<void> => {
    const agent = request.agent(app);
    const otherAgent = request.agent(app);
    const registered = await agent.post("/api/auth/register").send(owner);
    const otherRegistered = await otherAgent.post("/api/auth/register").send(other);
    expect(registered.status).to.equal(201);
    expect(otherRegistered.status).to.equal(201);
    const ownerId = new mongoose.Types.ObjectId(registered.body.data.id);
    const otherId = new mongoose.Types.ObjectId(otherRegistered.body.data.id);
    const now = Date.now();
    const [later, soon, , , foreign] = await Note.insertMany([
      { user: ownerId, title: "Later", content: "private content", deletedAt: new Date(now), purgeAt: new Date(now + 3 * DAY_MS - 900000) },
      { user: ownerId, title: "Soon", content: "private content", deletedAt: new Date(now), purgeAt: new Date(now + 3600000) },
      { user: ownerId, title: "Too far", deletedAt: new Date(now), purgeAt: new Date(now + 3 * DAY_MS + 900000) },
      { user: ownerId, title: "Active", deletedAt: null, purgeAt: new Date(now + DAY_MS) },
      { user: otherId, title: "Other private note", deletedAt: new Date(now), purgeAt: new Date(now + DAY_MS) }
    ]);
    if (!later || !soon || !foreign) throw new Error("Test notes were not created");
    const response = await agent.get("/api/notifications");
    expect(response.status).to.equal(200);
    expect(response.body).to.deep.equal({
      success: true, data: {
        notifications: [
          { id: soon.id, title: "Soon", daysRemaining: 1 },
          { id: later.id, title: "Later", daysRemaining: 3 }
        ],
        count: 2
      }
    });
    expect((await agent.get("/api/notifications")).body).to.deep.equal(response.body);
    const otherResponse = await otherAgent.get("/api/notifications");
    expect(otherResponse.body.data.notifications).to.deep.equal([
      { id: foreign.id, title: "Other private note", daysRemaining: 1 }
    ]);
    expect((await agent.post(`/api/notes/${foreign.id}/restore`)).status).to.equal(404);
    expect((await agent.post(`/api/notes/${soon.id}/restore`)).status).to.equal(200);
    const afterRestore = await agent.get("/api/notifications");
    expect(afterRestore.body.data).to.deep.equal({
      notifications: [{ id: later.id, title: "Later", daysRemaining: 3 }], count: 1
    });
    expect((await agent.delete(`/api/notes/${later.id}/permanent`)).status).to.equal(200);
    expect((await agent.get("/api/notifications")).body.data).to.deep.equal({ notifications: [], count: 0 });
  });

  it("uses inclusive three-day boundaries, rounded days, and deterministic ordering", async (): Promise<void> => {
    const agent = request.agent(app);
    const registered = await agent.post("/api/auth/register").send(owner);
    expect(registered.status).to.equal(201);
    const user = new mongoose.Types.ObjectId(registered.body.data.id);
    const now = new Date(Date.now() + 10 * DAY_MS);
    const timestamp = now.getTime();
    const [overdue, dueNow, next, edgeA, edgeB, outside] = await Note.insertMany([
      { user, title: "Overdue", deletedAt: new Date(), purgeAt: new Date(timestamp - 1) },
      { user, title: "Due now", deletedAt: new Date(), purgeAt: now },
      { user, title: "Next millisecond", deletedAt: new Date(), purgeAt: new Date(timestamp + 1) },
      { user, title: "Edge A", deletedAt: new Date(), purgeAt: new Date(timestamp + 3 * DAY_MS) },
      { user, title: "Edge B", deletedAt: new Date(), purgeAt: new Date(timestamp + 3 * DAY_MS) },
      { user, title: "Outside", deletedAt: new Date(), purgeAt: new Date(timestamp + 3 * DAY_MS + 1) }
    ]);
    if (!overdue || !dueNow || !next || !edgeA || !edgeB || !outside) throw new Error("Boundary notes were not created");
    const edgeItems = [
      { id: edgeA.id, title: "Edge A", daysRemaining: 3 },
      { id: edgeB.id, title: "Edge B", daysRemaining: 3 }
    ].sort((a, b) => a.id.localeCompare(b.id));
    const result = await listNotifications(user.toString(), now);
    expect(result).to.deep.equal({
      notifications: [
        { id: dueNow.id, title: "Due now", daysRemaining: 0 },
        { id: next.id, title: "Next millisecond", daysRemaining: 1 },
        ...edgeItems
      ],
      count: 4
    });
  });

  it("reports database failures without exposing internal details", async (): Promise<void> => {
    const agent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    mock.method(Note, "find", (): never => { throw new Error("private database detail"); });
    const response = await agent.get("/api/notifications");
    expect(response.status).to.equal(500);
    expect(response.body).to.deep.equal({
      success: false, error: { message: "Internal server error", code: "INTERNAL_SERVER_ERROR" }
    });
  });
});
