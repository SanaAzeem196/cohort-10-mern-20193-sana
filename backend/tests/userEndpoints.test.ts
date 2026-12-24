import { randomBytes } from "node:crypto";
import { expect } from "chai";
import type { Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { Category } from "../src/models/Category.ts";
import { Note } from "../src/models/Note.ts";
import { User } from "../src/models/User.ts";
import { testDatabase } from "./setup.ts";

describe("Profile endpoints", function (this: Mocha.Suite): void {
  this.timeout(120000);
  const config = {
    secret: randomBytes(32).toString("hex"),
    expiresInSeconds: 3600,
    rememberExpiresInSeconds: 2592000,
    secureCookies: false
  };
  const owner = {
    name: "Profile Owner", email: `profile-${randomBytes(12).toString("hex")}@example.invalid`,
    password: "example password", acceptTerms: true
  };
  const other = {
    name: "Other User", email: `profile-${randomBytes(12).toString("hex")}@example.invalid`,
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
    if (mongoose.connection.readyState === 1) await cleanup();
  });
  after(async (): Promise<void> => {
    await mongoose.disconnect();
  });

  it("requires authentication and rejects untrusted mutation origins", async (): Promise<void> => {
    expect((await request(app).put("/api/users/me").send({ name: "New" })).status).to.equal(401);
    expect((await request(app).get("/api/users/me/stats")).status).to.equal(401);
    expect((await request(app).put("/api/users/me/password").send({})).status).to.equal(401);
    expect((await request(app).put("/api/users/me/avatar").send({})).status).to.equal(401);
    expect((await request(app).delete("/api/users/me/avatar")).status).to.equal(401);

    const agent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    expect((await agent.put("/api/users/me").set("Origin", "https://untrusted.invalid").send({ name: "New" })).status).to.equal(403);
    expect((await agent.delete("/api/users/me/avatar").set("Origin", "https://untrusted.invalid")).status).to.equal(403);
  });

  it("updates only the caller's profile, validates fields, and enforces category ownership", async (): Promise<void> => {
    const agent = request.agent(app);
    const otherAgent = request.agent(app);
    const registered = await agent.post("/api/auth/register").send(owner);
    const otherRegistered = await otherAgent.post("/api/auth/register").send(other);
    expect(registered.status).to.equal(201);
    expect(otherRegistered.status).to.equal(201);
    expect(registered.body.data.settings).to.deep.equal({ autosave: false, defaultCategory: null });
    expect(registered.body.data.createdAt).to.be.a("string");
    const categories = await agent.get("/api/categories");
    const otherCategories = await otherAgent.get("/api/categories");
    const category = categories.body.data[0]._id;
    const foreignCategory = otherCategories.body.data[0]._id;
    const updated = await agent.put("/api/users/me").send({
      name: "  Updated Name  ", phone: "  123  ", location: "  Somewhere  ",
      settings: { autosave: true, defaultCategory: category }
    });
    expect(updated.status).to.equal(200);
    expect(updated.body.data).to.include({ name: "Updated Name", phone: "123", location: "Somewhere", email: owner.email });
    expect(updated.body.data.settings).to.deep.equal({ autosave: true, defaultCategory: category });
    expect(updated.body.data).not.to.have.property("password");
    expect((await agent.get("/api/auth/me")).body.data).to.deep.equal(updated.body.data);
    expect((await otherAgent.get("/api/auth/me")).body.data.name).to.equal(other.name);
    expect((await agent.put("/api/users/me").send({ settings: { defaultCategory: foreignCategory } })).status).to.equal(404);
    expect((await agent.put("/api/users/me").send({ settings: { defaultCategory: new mongoose.Types.ObjectId().toString() } })).status).to.equal(404);
    for (const invalid of [{ email: "other@example.invalid" }, { name: " " }, { phone: "x".repeat(31) },
      { settings: {} }, { settings: { autosave: "true" } }, { settings: { defaultCategory: "bad" } }, {}]) {
      expect((await agent.put("/api/users/me").send(invalid)).status).to.equal(400);
    }
    const partial = await agent.put("/api/users/me").send({ settings: { defaultCategory: null } });
    expect(partial.body.data.settings).to.deep.equal({ autosave: true, defaultCategory: null });
  });

  it("counts only the caller's active notes, distinct tags, categories, and trash", async (): Promise<void> => {
    const agent = request.agent(app);
    const otherAgent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    expect((await otherAgent.post("/api/auth/register").send(other)).status).to.equal(201);
    const first = await agent.post("/api/notes").send({ title: "First", content: "", pinned: true, tags: ["same", "one"] });
    const trashed = await agent.post("/api/notes").send({ title: "Trash", content: "", pinned: true, tags: ["trashed"] });
    await agent.post("/api/notes").send({ title: "Second", content: "", tags: ["same"] });
    await otherAgent.post("/api/notes").send({ title: "Other", content: "", pinned: true, tags: ["other"] });
    expect(first.status).to.equal(201);
    expect(trashed.status).to.equal(201);
    expect((await agent.delete(`/api/notes/${trashed.body.data._id}`)).status).to.equal(200);
    const stats = await agent.get("/api/users/me/stats");
    expect(stats.status).to.equal(200);
    expect(stats.body.data).to.deep.equal({ totalNotes: 2, pinnedNotes: 1, categories: 4, tags: 2, trashNotes: 1 });
    expect((await otherAgent.get("/api/users/me/stats")).body.data)
      .to.deep.equal({ totalNotes: 1, pinnedNotes: 1, categories: 4, tags: 1, trashNotes: 0 });
  });

  it("changes a password only after verification and uses the new hash for login", async (): Promise<void> => {
    const agent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    expect((await agent.put("/api/users/me/password").send({ currentPassword: "wrong password", newPassword: "new password" })).status).to.equal(400);
    expect((await agent.put("/api/users/me/password").send({ currentPassword: owner.password, newPassword: "short" })).status).to.equal(400);
    const changed = await agent.put("/api/users/me/password").send({ currentPassword: owner.password, newPassword: "new password" });
    expect(changed.status).to.equal(200);
    expect(JSON.stringify(changed.body)).not.to.include("password\":\"");
    expect((await request(app).post("/api/auth/login").send({ email: owner.email, password: owner.password })).status).to.equal(401);
    expect((await request(app).post("/api/auth/login").send({ email: owner.email, password: "new password" })).status).to.equal(200);
  });

  it("rate limits password change attempts", async (): Promise<void> => {
    const agent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await agent.put("/api/users/me/password").send({})).status).to.equal(400);
    }
    expect((await agent.put("/api/users/me/password").send({})).status).to.equal(429);
  });

  it("accepts only canonical image data URLs within the decoded 150 KiB limit and removes avatars", async (): Promise<void> => {
    const agent = request.agent(app);
    const otherAgent = request.agent(app);
    expect((await agent.post("/api/auth/register").send(owner)).status).to.equal(201);
    expect((await otherAgent.post("/api/auth/register").send(other)).status).to.equal(201);
    const bytes = Buffer.alloc(150 * 1024);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
    const avatar = `data:image/png;base64,${bytes.toString("base64")}`;
    expect((await agent.put("/api/users/me/avatar").send({ dataUrl: avatar })).status).to.equal(200);
    expect((await agent.get("/api/auth/me")).body.data.avatar).to.equal(avatar);
    expect((await otherAgent.get("/api/auth/me")).body.data.avatar).to.equal(null);
    const tooLarge = Buffer.concat([bytes, Buffer.from([0])]);
    for (const dataUrl of [
      `data:image/png;base64,${tooLarge.toString("base64")}`, "data:image/svg+xml;base64,PHN2Zz4=",
      "data:image/png;base64,!!!!", "data:image/jpeg;base64,iVBORw0KGgo=", "data:image/png;base64,iVBORw0KGgo"
    ]) {
      expect((await agent.put("/api/users/me/avatar").send({ dataUrl })).status).to.equal(400);
    }
    const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff]).toString("base64")}`;
    const webp = `data:image/webp;base64,${Buffer.from("RIFF0000WEBP").toString("base64")}`;
    expect((await agent.put("/api/users/me/avatar").send({ dataUrl: jpeg })).status).to.equal(200);
    expect((await agent.put("/api/users/me/avatar").send({ dataUrl: webp })).status).to.equal(200);
    const removed = await agent.delete("/api/users/me/avatar");
    expect(removed.status).to.equal(200);
    expect(removed.body.data.avatar).to.equal(null);
    expect((await agent.get("/api/auth/me")).body.data.avatar).to.equal(null);
  });

  it("returns defaults for accounts created before profile fields existed", async (): Promise<void> => {
    const agent = request.agent(app);
    const registered = await agent.post("/api/auth/register").send(owner);
    expect(registered.status).to.equal(201);
    await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(registered.body.data.id) }, {
      $unset: { phone: "", location: "", avatar: "", settings: "" }
    });
    const profile = await agent.get("/api/auth/me");
    expect(profile.status).to.equal(200);
    expect(profile.body.data).to.include({ phone: "", location: "", avatar: null });
    expect(profile.body.data.settings).to.deep.equal({ autosave: false, defaultCategory: null });
    const updated = await agent.put("/api/users/me").send({ settings: { autosave: true } });
    expect(updated.status).to.equal(200);
    expect(updated.body.data.settings).to.deep.equal({ autosave: true, defaultCategory: null });
  });
});
