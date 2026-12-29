import { randomBytes } from "node:crypto";
import { mock } from "node:test";
import { expect } from "chai";
import type { Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { Note } from "../src/models/Note.ts";
import { User } from "../src/models/User.ts";
import { Category } from "../src/models/Category.ts";
import { backfillNotes } from "../src/scripts/backfillNotes.ts";
import { testDatabase } from "./setup.ts";

describe("Notes endpoints", function (this: Mocha.Suite): void {
  this.timeout(120000);
  const config = {
    secret: randomBytes(32).toString("hex"),
    expiresInSeconds: 3600,
    rememberExpiresInSeconds: 2592000,
    secureCookies: false
  };
  let app: Express;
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
    await Promise.all([User.init(), Note.init(), Category.init()]);
  });

  async function cleanupTestUsers(): Promise<void> {
    const filter = { email: { $in: [ownerCredentials.email, otherCredentials.email] } };
    const users = await User.find(filter).select("_id");
    const ids = users.map((user): mongoose.Types.ObjectId => user._id);
    if (ids.length > 0) {
      await Note.deleteMany({ user: { $in: ids } });
      await Category.deleteMany({ user: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
  }

  beforeEach(async (): Promise<void> => {
    await cleanupTestUsers();
    app = createApp("http://localhost:5173", config);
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
    expect((await request(app).patch("/api/notes/not-an-id/pin").send({ pinned: true })).status).to.equal(401);
    expect((await request(app).get("/api/notes/trash")).status).to.equal(401);
    expect((await request(app).post("/api/notes/not-an-id/restore")).status).to.equal(401);
    expect((await request(app).delete("/api/notes/not-an-id/permanent")).status).to.equal(401);
    expect((await request(app).post("/api/notes/trash/restore-all")).status).to.equal(401);
    expect((await request(app).delete("/api/notes/trash")).status).to.equal(401);
    expect((await request(app).get("/api/categories")).status).to.equal(401);
    expect((await request(app).post("/api/categories").send({ name: "New" })).status).to.equal(401);
    expect((await request(app).get("/api/tags")).status).to.equal(401);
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
    expect(created.body.data.contentText).to.equal("Safe text");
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
    expect((await owner.get(`/api/notes/${ownerNoteId}`)).body.data.contentText).to.equal("Safe");

    expect((await other.get(`/api/notes/${ownerNoteId}`)).status).to.equal(404);
    expect((await other.put(`/api/notes/${ownerNoteId}`).send({ title: "Hijacked" })).status).to.equal(404);
    expect((await other.delete(`/api/notes/${ownerNoteId}`)).status).to.equal(404);
    expect((await owner.get(`/api/notes/${otherNoteId}`)).status).to.equal(404);
    expect((await owner.put(`/api/notes/${otherNoteId}`).send({ title: "Hijacked" })).status).to.equal(404);
    expect((await owner.delete(`/api/notes/${otherNoteId}`)).status).to.equal(404);

    expect((await owner.delete(`/api/notes/${ownerNoteId}`)).status).to.equal(200);
    expect((await owner.get(`/api/notes/${ownerNoteId}`)).status).to.equal(404);
  });

  it("moves notes to Trash, hides them from active operations, and restores them", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    expect((await other.post("/api/auth/register").send(otherCredentials)).status).to.equal(201);
    const created = await owner.post("/api/notes").send({
      title: "Keep me", content: "<p>Body</p>", tags: ["keep"], pinned: true
    });
    expect(created.status).to.equal(201);
    const id: string = created.body.data._id;
    expect((await owner.delete(`/api/notes/${id}`)).body.data.message).to.equal("Note moved to Trash");

    const trash = await owner.get("/api/notes/trash");
    expect(trash.status).to.equal(200);
    expect(trash.body.data).to.have.length(1);
    const trashed = trash.body.data[0];
    expect(trashed).to.include({ _id: id, title: "Keep me", daysRemaining: 30 });
    expect(Date.parse(trashed.purgeAt) - Date.parse(trashed.deletedAt)).to.equal(30 * 24 * 60 * 60 * 1000);
    expect((await owner.get("/api/notes")).body.data).to.have.length(0);
    expect((await owner.get("/api/tags")).body.data).to.deep.equal([]);
    expect((await owner.get(`/api/notes/${id}`)).status).to.equal(404);
    expect((await owner.put(`/api/notes/${id}`).send({ title: "Changed" })).status).to.equal(404);
    expect((await owner.patch(`/api/notes/${id}/pin`).send({ pinned: false })).status).to.equal(404);
    expect((await owner.delete(`/api/notes/${id}`)).status).to.equal(404);
    expect((await other.get("/api/notes/trash")).body.data).to.deep.equal([]);
    expect((await other.post(`/api/notes/${id}/restore`)).status).to.equal(404);
    expect((await other.delete(`/api/notes/${id}/permanent`)).status).to.equal(404);

    await Note.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { purgeAt: new Date(Date.now() + 23 * 60 * 60 * 1000) } }
    );
    expect((await owner.get("/api/notes/trash")).body.data[0].daysRemaining).to.equal(1);
    const restored = await owner.post(`/api/notes/${id}/restore`);
    expect(restored.status).to.equal(200);
    expect(restored.body.data).to.include({ _id: id, deletedAt: null, purgeAt: null, pinned: true });
    expect(restored.body.data.tags).to.deep.equal(["keep"]);
    expect((await owner.get(`/api/notes/${id}`)).body.data.content).to.equal("<p>Body</p>");
    expect((await owner.get("/api/tags")).body.data).to.deep.equal([{ tag: "keep", count: 1 }]);
    expect((await owner.post(`/api/notes/${id}/restore`)).status).to.equal(404);
    expect((await owner.delete(`/api/notes/${id}/permanent`)).status).to.equal(404);
    expect((await owner.delete(`/api/notes/${id}`)).status).to.equal(200);
    expect((await owner.delete(`/api/notes/${id}/permanent`)).status).to.equal(200);
    expect(await Note.findById(id)).to.equal(null);
    expect((await owner.delete(`/api/notes/${id}/permanent`)).status).to.equal(404);
  });

  it("scopes bulk Trash operations to the caller and preserves active notes", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    expect((await other.post("/api/auth/register").send(otherCredentials)).status).to.equal(201);
    const first = await owner.post("/api/notes").send({ title: "First", content: "" });
    const second = await owner.post("/api/notes").send({ title: "Second", content: "" });
    const active = await owner.post("/api/notes").send({ title: "Active", content: "" });
    const foreign = await other.post("/api/notes").send({ title: "Foreign", content: "" });
    for (const id of [first.body.data._id, second.body.data._id]) {
      expect((await owner.delete(`/api/notes/${id}`)).status).to.equal(200);
    }
    expect((await other.delete(`/api/notes/${foreign.body.data._id}`)).status).to.equal(200);
    const restored = await owner.post("/api/notes/trash/restore-all");
    expect(restored.status).to.equal(200);
    expect(restored.body.data).to.deep.equal({ restoredCount: 2 });
    expect((await owner.get("/api/notes/trash")).body.data).to.deep.equal([]);
    expect((await owner.get("/api/notes")).body.data).to.have.length(3);
    expect((await other.get("/api/notes/trash")).body.data).to.have.length(1);
    expect((await owner.post("/api/notes/trash/restore-all")).body.data).to.deep.equal({ restoredCount: 0 });

    expect((await owner.delete(`/api/notes/${first.body.data._id}`)).status).to.equal(200);
    expect((await owner.delete(`/api/notes/${second.body.data._id}`)).status).to.equal(200);
    const emptied = await owner.delete("/api/notes/trash");
    expect(emptied.status).to.equal(200);
    expect(emptied.body.data).to.deep.equal({ deletedCount: 2 });
    expect((await owner.delete("/api/notes/trash")).body.data).to.deep.equal({ deletedCount: 0 });
    expect((await owner.get(`/api/notes/${active.body.data._id}`)).status).to.equal(200);
    expect((await other.get("/api/notes/trash")).body.data).to.have.length(1);
    expect((await other.post(`/api/notes/${foreign.body.data._id}/restore`)).status).to.equal(200);
  });

  it("creates the Trash TTL index and rejects invalid IDs and untrusted mutations", async (): Promise<void> => {
    const indexes = await Note.collection.indexes();
    expect(indexes.some((index) => index.key.purgeAt === 1 && index.expireAfterSeconds === 0)).to.equal(true);
    const owner = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    expect((await owner.post("/api/notes/not-an-id/restore")).status).to.equal(404);
    expect((await owner.delete("/api/notes/not-an-id/permanent")).status).to.equal(404);
    const created = await owner.post("/api/notes").send({ title: "Blocked", content: "" });
    const id: string = created.body.data._id;
    expect((await owner.delete(`/api/notes/${id}`)).status).to.equal(200);
    const origin = "https://example.invalid";
    expect((await owner.post(`/api/notes/${id}/restore`).set("Origin", origin)).status).to.equal(403);
    expect((await owner.delete(`/api/notes/${id}/permanent`).set("Origin", origin)).status).to.equal(403);
    expect((await owner.post("/api/notes/trash/restore-all").set("Origin", origin)).status).to.equal(403);
    expect((await owner.delete("/api/notes/trash").set("Origin", origin)).status).to.equal(403);
    expect((await owner.get("/api/notes/trash")).body.data).to.have.length(1);
  });

  it("enforces visible text and raw HTML limits separately on create and update", async function (this: Mocha.Context): Promise<void> {
    this.timeout(180_000);
    const owner = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    const content = `<p>${"&amp;".repeat(50_000)}</p>`;
    const created = await owner.post("/api/notes").send({ title: "Limits", content });
    expect(created.status).to.equal(201);
    expect(created.body.data.contentText).to.equal("&".repeat(50_000));
    const id = created.body.data._id;
    expect((await owner.post("/api/notes").send({
      title: "Too long", content: `<p>${"a".repeat(50_001)}</p>`
    })).status).to.equal(400);
    expect((await owner.put(`/api/notes/${id}`).send({
      content: `<p>${"a".repeat(50_001)}</p>`
    })).status).to.equal(400);
    expect((await owner.post("/api/notes").send({
      title: "Raw limit", content: `<p>${"<span></span>".repeat(23_077)}</p>`
    })).status).to.equal(400);
    const unicodeText = "😀".repeat(25_000) + "e\u0301".repeat(25_000);
    expect((await owner.post("/api/notes").send({
      title: "Unicode limit", content: `<p>${unicodeText}</p>`
    })).status).to.equal(201);
    expect((await owner.post("/api/notes").send({
      title: "Unicode limit exceeded", content: `<p>${unicodeText}e\u0301</p>`
    })).status).to.equal(400);
    const stored = await owner.get(`/api/notes/${id}`);
    expect(stored.body.data.contentText).to.equal("&".repeat(50_000));
  });

  it("backfills only missing fields without changing existing values or timestamps", async (): Promise<void> => {
    const owner = request.agent(app);
    const registered = await owner.post("/api/auth/register").send(ownerCredentials);
    const user = new mongoose.Types.ObjectId(registered.body.data.id);
    const first = await Note.create({ user, title: "First", content: "<p>Tea &amp; coffee</p>" });
    const second = await Note.create({
      user, title: "Second", content: "<p>Existing</p>", pinned: true, tags: ["work"]
    });

    const third = await Note.create({ user, title: "Third", content: "<p>Text</p>", contentText: "Custom" });
    await Note.collection.updateOne({ _id: first._id }, { $unset: { contentText: "", pinned: "", tags: "" } });
    await Note.collection.updateOne({ _id: second._id }, { $unset: { contentText: "" } });
    const originalUpdatedAt = first.updatedAt.getTime();

    expect(await backfillNotes([first._id, second._id, third._id])).to.deep.equal({ examined: 2, updated: 2, skipped: 0 });
    const filled = await Note.collection.findOne({ _id: first._id });
    const partial = await Note.collection.findOne({ _id: second._id });
    const untouched = await Note.collection.findOne({ _id: third._id });
    expect(filled?.contentText).to.equal("Tea & coffee");
    expect(filled?.pinned).to.equal(false);
    expect(filled?.tags).to.deep.equal([]);
    expect(filled?.updatedAt.getTime()).to.equal(originalUpdatedAt);
    expect(untouched?.contentText).to.equal("Custom");
    expect(partial?.contentText).to.equal("Existing");
    expect(partial?.pinned).to.equal(true);
    expect(partial?.tags).to.deep.equal(["work"]);
    expect(await backfillNotes([first._id, second._id, third._id])).to.deep.equal({ examined: 0, updated: 0, skipped: 0 });
  });

  it("does not overwrite a note changed while the backfill is running", async (): Promise<void> => {
    const owner = request.agent(app);
    const registered = await owner.post("/api/auth/register").send(ownerCredentials);
    const user = new mongoose.Types.ObjectId(registered.body.data.id);
    const note = await Note.create({ user, title: "Concurrent", content: "<p>Before</p>" });
    await Note.collection.updateOne({ _id: note._id }, { $unset: { contentText: "" } });
    const updateOne = Note.collection.updateOne.bind(Note.collection);
    const hook = mock.method(Note.collection, "updateOne", async (filter, update, options) => {
      await updateOne({ _id: note._id }, { $set: { content: "<p>After</p>" } });
      return updateOne(filter, update, options);
    });
    try {
      expect(await backfillNotes([note._id])).to.deep.equal({ examined: 1, updated: 0, skipped: 1 });
    } finally {
      hook.mock.restore();
    }
    expect(await backfillNotes([note._id])).to.deep.equal({ examined: 1, updated: 1, skipped: 0 });
    expect((await Note.collection.findOne({ _id: note._id }))?.contentText).to.equal("After");
  });

  it("scopes categories, note metadata, and pinning to the authenticated user", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    expect((await other.post("/api/auth/register").send(otherCredentials)).status).to.equal(201);
    const created = await owner.post("/api/categories").send({ name: "  Project  " });
    expect(created.status).to.equal(201);
    expect(created.body.data).to.include({ name: "Project", color: "#2C533E" });
    const categoryId: string = created.body.data._id;
    expect((await owner.post("/api/categories").send({ name: "pROJECT" })).status).to.equal(409);
    expect((await owner.post("/api/categories").send({ name: "Bad", color: "#000000" })).status).to.equal(400);
    expect((await owner.post("/api/categories").set("Origin", "https://example.invalid").send({ name: "Blocked" })).status)
      .to.equal(403);
    const otherCategories = await other.get("/api/categories");
    expect(otherCategories.status).to.equal(200);
    expect(otherCategories.body.data.map((category: { _id: string }) => category._id)).not.to.include(categoryId);
    expect((await other.post("/api/notes").send({
      title: "Not allowed", content: "<p>Text</p>", category: categoryId
    })).status).to.equal(404);
    const note = await owner.post("/api/notes").send({
      title: "Owner", content: "<p>Text</p>", category: categoryId, tags: ["  WORK  "], pinned: false
    });
    expect(note.status).to.equal(201);
    expect(note.body.data.category).to.equal(categoryId);
    expect(note.body.data.tags).to.deep.equal(["work"]);
    const id: string = note.body.data._id;
    expect((await other.patch(`/api/notes/${id}/pin`).send({ pinned: true })).status).to.equal(404);
    expect((await owner.patch(`/api/notes/${id}/pin`).send({ pinned: "true" })).status).to.equal(400);
    expect((await owner.patch(`/api/notes/${id}/pin`).set("Origin", "https://example.invalid").send({ pinned: true })).status)
      .to.equal(403);
    expect((await owner.patch(`/api/notes/${id}/pin`).send({ pinned: true })).body.data.pinned).to.equal(true);
    expect((await owner.patch(`/api/notes/${id}/pin`).send({ pinned: false })).body.data.pinned).to.equal(false);
    expect((await owner.put(`/api/notes/${id}`).send({ category: null, tags: ["  New  "] })).body.data)
      .to.include({ category: null });
    expect((await owner.get(`/api/notes/${id}`)).body.data.tags).to.deep.equal(["new"]);
    expect((await owner.put(`/api/notes/${id}`).send({ tags: ["has spaces"] })).status).to.equal(400);
  });

  it("searches, filters, sorts, and paginates only active notes belonging to the caller", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    const ownerRegistration = await owner.post("/api/auth/register").send(ownerCredentials);
    expect(ownerRegistration.status).to.equal(201);
    expect((await other.post("/api/auth/register").send(otherCredentials)).status).to.equal(201);
    const category = await owner.post("/api/categories").send({ name: "Projects" });
    const categoryId: string = category.body.data._id;
    const otherCategory = (await other.get("/api/categories")).body.data[0]._id;
    const alpha = await owner.post("/api/notes").send({
      title: "alpha.+", content: "<p>Red</p>", category: categoryId, tags: ["work", "shared", "work"], pinned: true
    });
    const beta = await owner.post("/api/notes").send({
      title: "beta", content: "<p>Find me</p>", tags: ["shared"]
    });
    expect(alpha.status).to.equal(201);
    expect(beta.status).to.equal(201);
    const gamma = await owner.post("/api/notes").send({
      title: "gamma", content: "<p>Green</p>", category: categoryId, tags: ["another"]
    });
    expect(gamma.status).to.equal(201);
    for (const [id, createdAt, updatedAt] of [
      [alpha.body.data._id, "2020-01-02", "2020-01-03"],
      [beta.body.data._id, "2020-01-03", "2020-01-01"],
      [gamma.body.data._id, "2020-01-01", "2020-01-02"]
    ]) {
      await Note.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(id), user: new mongoose.Types.ObjectId(ownerRegistration.body.data.id) },
        { $set: { createdAt: new Date(createdAt), updatedAt: new Date(updatedAt) } }
      );
    }
    await Note.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(beta.body.data._id), user: new mongoose.Types.ObjectId(ownerRegistration.body.data.id) },
      { $unset: { pinned: "" } }
    );
    const deleted = await owner.post("/api/notes").send({ title: "Deleted", content: "<p>Text</p>", tags: ["shared"] });
    await Note.updateOne({ _id: deleted.body.data._id, user: ownerRegistration.body.data.id }, { $set: { deletedAt: new Date() } });
    expect((await other.post("/api/notes").send({
      title: "private", content: "<p>Find me</p>", tags: ["shared"]
    })).status).to.equal(201);

    const first = await owner.get("/api/notes").query({ sort: "title_asc", limit: 2, page: 1 });
    const second = await owner.get("/api/notes").query({ sort: "title_asc", limit: 2, page: 2 });
    expect(first.body.data.map((note: { title: string }) => note.title)).to.deep.equal(["alpha.+", "beta"]);
    expect(first.body.meta).to.deep.equal({ page: 1, limit: 2, total: 3 });
    expect(second.body.data.map((note: { title: string }) => note.title)).to.deep.equal(["gamma"]);
    for (const [sort, titles] of [
      ["updated_desc", ["alpha.+", "gamma", "beta"]],
      ["updated_asc", ["beta", "gamma", "alpha.+"]],
      ["created_desc", ["beta", "alpha.+", "gamma"]]
    ] as const) {
      const response = await owner.get("/api/notes").query({ sort });
      expect(response.body.data.map((note: { title: string }) => note.title)).to.deep.equal(titles);
    }
    expect((await owner.get("/api/notes").query({ q: "  .+  " })).body.data).to.have.length(1);
    expect((await owner.get("/api/notes").query({ q: "fInD Me" })).body.data).to.have.length(1);
    expect((await owner.get("/api/notes").query({ q: "WORK" })).body.data).to.have.length(1);
    expect((await owner.get("/api/notes").query({ category: categoryId, pinned: "true" })).body.data).to.have.length(1);
    expect((await owner.get("/api/notes").query({ category: "none", tag: " SHARED " })).body.data).to.have.length(1);
    expect((await owner.get("/api/notes").query({ pinned: "false" })).body.data).to.have.length(2);
    expect((await owner.get("/api/notes").query({ category: otherCategory })).status).to.equal(404);
    expect((await owner.get("/api/notes").query({ limit: 101 })).status).to.equal(400);
    expect((await owner.get("/api/notes").query({ page: 0 })).status).to.equal(400);
    expect((await owner.get("/api/notes").query({ q: "x".repeat(101) })).status).to.equal(400);
    expect((await owner.get("/api/notes").query({ q: ["first", "second"] })).status).to.equal(400);
    expect((await owner.get("/api/tags")).body.data).to.deep.equal([
      { tag: "another", count: 1 }, { tag: "shared", count: 2 }, { tag: "work", count: 1 }
    ]);
  });

  it("preserves note data when another user's category or note is supplied", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    expect((await other.post("/api/auth/register").send(otherCredentials)).status).to.equal(201);
    const ownCategory = await owner.post("/api/categories").send({ name: "Owned" });
    const foreignCategory = await other.post("/api/categories").send({ name: "Foreign" });
    const created = await owner.post("/api/notes").send({
      title: "Original", content: "<p>Original text</p>", category: ownCategory.body.data._id,
      tags: ["original"], pinned: false
    });
    expect(created.status).to.equal(201);
    const id: string = created.body.data._id;
    const change = { title: "Changed", category: foreignCategory.body.data._id, tags: ["changed"], pinned: true };
    const rejectedCategory = await owner.put(`/api/notes/${id}`).send(change);
    expect(rejectedCategory.status).to.equal(404);
    expect(rejectedCategory.body.error.code).to.equal("CATEGORY_NOT_FOUND");
    const rejectedNote = await other.put(`/api/notes/${id}`).send(change);
    expect(rejectedNote.status).to.equal(404);
    expect(rejectedNote.body.error.code).to.equal("NOTE_NOT_FOUND");
    expect((await other.patch(`/api/notes/${id}/pin`).send({ pinned: true })).status).to.equal(404);
    const saved = await owner.get(`/api/notes/${id}`);
    expect(saved.body.data).to.include({ title: "Original", category: ownCategory.body.data._id, pinned: false });
    expect(saved.body.data.tags).to.deep.equal(["original"]);
  });

  it("keeps category names unique per user under concurrent requests", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    expect((await other.post("/api/auth/register").send(otherCredentials)).status).to.equal(201);
    const attempts = await Promise.all([
      owner.post("/api/categories").send({ name: "Plan" }),
      owner.post("/api/categories").send({ name: "pLAN" })
    ]);
    expect(attempts.map((response) => response.status).sort()).to.deep.equal([201, 409]);
    expect((await other.post("/api/categories").send({ name: "PLAN" })).status).to.equal(201);
    const ownerCategories = await owner.get("/api/categories");
    const otherCategories = await other.get("/api/categories");
    expect(ownerCategories.body.data.filter((category: { name: string }) => category.name.toLowerCase() === "plan"))
      .to.have.length(1);
    expect(otherCategories.body.data.filter((category: { name: string }) => category.name.toLowerCase() === "plan"))
      .to.have.length(1);
  });

  it("paginates tied timestamps without missing, duplicating, or exposing notes", async (): Promise<void> => {
    const owner = request.agent(app);
    const other = request.agent(app);
    const registered = await owner.post("/api/auth/register").send(ownerCredentials);
    const otherRegistered = await other.post("/api/auth/register").send(otherCredentials);
    expect(registered.status).to.equal(201);
    expect(otherRegistered.status).to.equal(201);
    const user = new mongoose.Types.ObjectId(registered.body.data.id);
    const timestamp = new Date("2020-01-01T00:00:00.000Z");
    const ids = Array.from({ length: 105 }, (): mongoose.Types.ObjectId => new mongoose.Types.ObjectId());
    await Note.insertMany(ids.map((_id) => ({
      _id, user, title: "Same", content: "<p>Text</p>", contentText: "Text",
      createdAt: timestamp, updatedAt: timestamp
    })));
    await Note.create({
      user: new mongoose.Types.ObjectId(otherRegistered.body.data.id),
      title: "Other", content: "<p>Private</p>", contentText: "Private"
    });
    const received: string[] = [];
    for (let page = 1; page <= 6; page += 1) {
      const response = await owner.get("/api/notes").query({ page });
      expect(response.status).to.equal(200);
      expect(response.body.meta).to.deep.equal({ page, limit: 20, total: 105 });
      received.push(...response.body.data.map((note: { _id: string }) => note._id));
    }
    const expected = ids.map((id) => id.toString()).sort().reverse();
    expect(received).to.deep.equal(expected);
    const beyond = await owner.get("/api/notes").query({ page: 7 });
    expect(beyond.body.data).to.deep.equal([]);
    expect(beyond.body.meta).to.deep.equal({ page: 7, limit: 20, total: 105 });
  });

  it("enforces the exact raw HTML cap independently of sanitized text", async (): Promise<void> => {
    const owner = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    const content = "<p>x</p>" + " ".repeat(299_992);
    expect(content.length).to.equal(300_000);
    const accepted = await owner.post("/api/notes").send({ title: "Raw boundary", content });
    expect(accepted.status).to.equal(201);
    expect(accepted.body.data.contentText).to.equal("x");
    const rejected = await owner.post("/api/notes").send({ title: "Raw boundary", content: `${content} ` });
    expect(rejected.status).to.equal(400);
    expect(rejected.body.error.code).to.equal("VALIDATION_ERROR");
  });

  it("saves an empty note body when the title is present", async (): Promise<void> => {
    const owner = request.agent(app);
    expect((await owner.post("/api/auth/register").send(ownerCredentials)).status).to.equal(201);
    const created = await owner.post("/api/notes").send({ title: "Blank", content: "" });
    expect(created.status).to.equal(201);
    expect(created.body.data).to.include({ content: "", contentText: "" });
    const updated = await owner.put(`/api/notes/${created.body.data._id}`).send({ content: "" });
    expect(updated.status).to.equal(200);
    expect(updated.body.data).to.include({ content: "", contentText: "" });
    const sanitized = await owner.put(`/api/notes/${created.body.data._id}`).send({ content: "<script>removed</script>" });
    expect(sanitized.status).to.equal(200);
    expect(sanitized.body.data).to.include({ content: "", contentText: "" });
    expect((await owner.post("/api/notes").send({ title: "Blank" })).status).to.equal(400);
    expect((await owner.post("/api/notes").send({ title: "Blank", content: null })).status).to.equal(400);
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
