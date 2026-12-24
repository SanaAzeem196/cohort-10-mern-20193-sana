import { randomBytes } from "node:crypto";
import { expect } from "chai";
import type { Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { Note } from "../src/models/Note.ts";
import { User } from "../src/models/User.ts";
import { testDatabase } from "./setup.ts";

describe("Notes endpoints", function (this: Mocha.Suite): void {
  this.timeout(120000);
  const config = {
    secret: randomBytes(32).toString("hex"),
    expiresInSeconds: 3600,
    rememberExpiresInSeconds: 2592000,
    secureCookies: false
  };
  const app: Express = createApp("http://localhost:5173", config);
  const ownerCredentials = {
    name: "Owner",
    email: `owner-${randomBytes(12).toString("hex")}@example.invalid`,
    password: "owner password",
    acceptTerms: true
  };
  const otherCredentials = {
    name: "Other",
    email: `other-${randomBytes(12).toString("hex")}@example.invalid`,
    password: "other password",
    acceptTerms: true
  };
  let ownerId: string;
  let otherId: string;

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
    await Promise.all([User.init(), Note.init()]);
  });

  async function cleanupTestUsers(): Promise<void> {
    const filter = { email: { $in: [ownerCredentials.email, otherCredentials.email] } };
    const users = await User.find(filter).select("_id");
    const ids = users.map((user): mongoose.Types.ObjectId => user._id);
    if (ids.length > 0) {
      await Note.deleteMany({ user: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
  }

  beforeEach(async (): Promise<void> => {
    await cleanupTestUsers();
    ownerId = "";
    otherId = "";
  });

  afterEach(async (): Promise<void> => {
    if (mongoose.connection.readyState === 1) {
      await cleanupTestUsers();
    }
  });

  after(async (): Promise<void> => {
    if (mongoose.connection.readyState === 1) {
      await cleanupTestUsers();
    }
    await mongoose.disconnect();
  });

  it("requires authentication for every Notes endpoint", async (): Promise<void> => {
    expect((await request(app).get("/api/notes")).status).to.equal(401);
    expect((await request(app).post("/api/notes").send({ title: "Title", content: "<p>Text</p>" })).status).to.equal(401);
    expect((await request(app).get("/api/notes/not-an-id")).status).to.equal(401);
    expect((await request(app).put("/api/notes/not-an-id").send({ title: "Changed" })).status).to.equal(401);
    expect((await request(app).delete("/api/notes/not-an-id")).status).to.equal(401);
  });

  it("creates, lists, reads, updates, and deletes only the owner's notes", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    const ownerRegistration = await owner.post("/api/auth/register").send(ownerCredentials);
    const otherRegistration = await other.post("/api/auth/register").send(otherCredentials);
    expect(ownerRegistration.status).to.equal(201);
    expect(otherRegistration.status).to.equal(201);
    ownerId = ownerRegistration.body.data.id;
    otherId = otherRegistration.body.data.id;

    const created = await owner.post("/api/notes").send({
      title: "  Owner note  ",
      content: '<p onclick="alert(1)">Safe <strong>text</strong></p><script>alert(1)</script>'
    });
    expect(created.status).to.equal(201);
    expect(created.body.success).to.equal(true);
    expect(created.body.data.title).to.equal("Owner note");
    expect(created.body.data.content).to.equal("<p>Safe <strong>text</strong></p>");
    expect(created.body.data.user).to.equal(ownerId);

    const otherCreated = await other.post("/api/notes").send({
      title: "Other note",
      content: "<p>Private</p>"
    });
    expect(otherCreated.status).to.equal(201);

    const ownerList = await owner.get("/api/notes");
    expect(ownerList.status).to.equal(200);
    expect(ownerList.body.data).to.have.length(1);
    expect(ownerList.body.data[0].title).to.equal("Owner note");

    const otherList = await other.get("/api/notes");
    expect(otherList.status).to.equal(200);
    expect(otherList.body.data).to.have.length(1);
    expect(otherList.body.data[0].title).to.equal("Other note");

    const ownerNoteId = created.body.data._id;
    const otherNoteId = otherCreated.body.data._id;

    expect((await owner.get(`/api/notes/${ownerNoteId}`)).status).to.equal(200);
    expect((await owner.put(`/api/notes/${ownerNoteId}`).send({
      title: "Updated",
      content: "<p><em>Safe</em></p><img src=x onerror=alert(1)>"
    })).status).to.equal(200);
    expect((await owner.get(`/api/notes/${ownerNoteId}`)).body.data.content)
      .to.equal("<p><em>Safe</em></p>");

    expect((await other.get(`/api/notes/${ownerNoteId}`)).status).to.equal(404);
    expect((await other.put(`/api/notes/${ownerNoteId}`).send({ title: "Hijacked" })).status).to.equal(404);
    expect((await other.delete(`/api/notes/${ownerNoteId}`)).status).to.equal(404);
    expect((await owner.get(`/api/notes/${otherNoteId}`)).status).to.equal(404);
    expect((await owner.put(`/api/notes/${otherNoteId}`).send({ title: "Hijacked" })).status).to.equal(404);
    expect((await owner.delete(`/api/notes/${otherNoteId}`)).status).to.equal(404);

    expect((await owner.delete(`/api/notes/${ownerNoteId}`)).status).to.equal(200);
    expect((await owner.get(`/api/notes/${ownerNoteId}`)).status).to.equal(404);
  });

  it("rejects malformed note input and note IDs", async (): Promise<void> => {
    const owner = request.agent(app);
    const registered = await owner.post("/api/auth/register").send(ownerCredentials);
    expect(registered.status).to.equal(201);
    ownerId = registered.body.data.id;

    expect((await owner.post("/api/notes").send({ title: " ", content: "<p>Text</p>" })).status).to.equal(400);
    expect((await owner.post("/api/notes").send({
      title: "Unexpected", content: "<p>Text</p>", user: otherId
    })).status).to.equal(400);
    expect((await owner.put("/api/notes/not-an-id").send({})).status).to.equal(400);
    expect((await owner.get("/api/notes/not-an-id")).status).to.equal(404);
    expect((await owner.delete("/api/notes/not-an-id")).status).to.equal(404);
  });

  it("rejects a cross-origin mutation", async (): Promise<void> => {
    const owner = request.agent(app);
    const registered = await owner.post("/api/auth/register").send(ownerCredentials);
    expect(registered.status).to.equal(201);
    ownerId = registered.body.data.id;

    const response = await owner.post("/api/notes")
      .set("Origin", "https://example.invalid")
      .send({ title: "Blocked", content: "<p>Text</p>" });
    expect(response.status).to.equal(403);
    expect(response.body.error.code).to.equal("FORBIDDEN");
  });
});
