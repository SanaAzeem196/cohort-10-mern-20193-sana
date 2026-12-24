import { expect } from "chai";
import mongoose from "mongoose";
import { Note } from "../src/models/Note.ts";
import { createNoteSchema, listNotesSchema, pinNoteSchema, updateNoteSchema } from "../src/validation/noteSchemas.ts";
import { createCategorySchema } from "../src/validation/categorySchemas.ts";

describe("Note model and validation", (): void => {
  it("stores an owner reference and normalizes title and update timestamps", async (): Promise<void> => {
    const ownerId = new mongoose.Types.ObjectId();
    const note = new Note({ title: "  Meeting notes  ", content: "<p>Agenda</p>", user: ownerId });
    await note.validate();

    expect(note.title).to.equal("Meeting notes");
    expect(note.user.toString()).to.equal(ownerId.toString());
    const indexes = Note.schema.indexes();
    expect(indexes.some(([fields]) => fields.user === 1 && fields.updatedAt === -1)).to.equal(true);
    expect(indexes.some(([fields, options]) => fields.purgeAt === 1 && options.expireAfterSeconds === 0)).to.equal(true);
  });

  it("rejects a missing owner and oversized title", async (): Promise<void> => {
    const note = new Note({ title: "a".repeat(201), content: "x".repeat(100_001) });
    let validationError: unknown;
    try {
      await note.validate();
    } catch (error: unknown) {
      validationError = error;
    }

    expect(validationError).to.be.instanceOf(Error);
  });

  it("sets note defaults and normalizes and validates tags", async (): Promise<void> => {
    const note = new Note({ title: "Notes", content: "<p>Text</p>", user: new mongoose.Types.ObjectId(), tags: ["  Work  "] });
    await note.validate();
    expect(note.tags).to.deep.equal(["work"]);
    expect(note.pinned).to.equal(false);
    expect(note.category).to.equal(null);
    expect(note.deletedAt).to.equal(null);
    expect(note.purgeAt).to.equal(null);
    note.tags = ["invalid tag"];
    let validationError: unknown;
    try {
      await note.validate();
    } catch (error: unknown) {
      validationError = error;
    }
    expect(validationError).to.be.instanceOf(mongoose.Error.ValidationError);
    expect(note.errors).to.have.property("tags.0");
    note.tags = Array.from({ length: 11 }, (): string => "tag");
    validationError = undefined;
    try {
      await note.validate();
    } catch (error: unknown) {
      validationError = error;
    }
    expect(validationError).to.be.instanceOf(mongoose.Error.ValidationError);
    expect(note.errors).to.have.property("tags");
  });

  it("validates create and update schemas without accepting unexpected fields", (): void => {
    expect(createNoteSchema.parse({ title: "  Notes  ", content: "<p>Text</p>" }))
      .to.deep.equal({ title: "Notes", content: "<p>Text</p>" });
    expect(createNoteSchema.safeParse({ title: "Notes", content: "<p>Text</p>", user: "other" }).success)
      .to.equal(false);
    expect(updateNoteSchema.safeParse({}).success).to.equal(false);
    expect(createNoteSchema.safeParse({ title: "Notes", content: "x".repeat(300_001) }).success).to.equal(false);
  });

  it("normalizes valid metadata and rejects values outside its boundaries", (): void => {
    const category = new mongoose.Types.ObjectId().toString();
    const tags = Array.from({ length: 10 }, (_, index): string => ` TAG${index} `);
    const result = createNoteSchema.parse({ title: "Notes", content: "<p>Text</p>", category, tags, pinned: true });
    expect(result.tags).to.deep.equal(Array.from({ length: 10 }, (_, index): string => `tag${index}`));
    expect(createNoteSchema.safeParse({ title: "Notes", content: "Text", tags: ["x".repeat(30)] }).success).to.equal(true);
    for (const invalid of [
      { tags: [...tags, "extra"] },
      { tags: ["x".repeat(31)] },
      { tags: ["   "] },
      { tags: ["two words"] },
      { category: "not-an-id" },
      { pinned: "true" }
    ]) {
      expect(createNoteSchema.safeParse({ title: "Notes", content: "Text", ...invalid }).success).to.equal(false);
    }
    expect(updateNoteSchema.safeParse({ category: null, tags: [], pinned: false }).success).to.equal(true);
    expect(pinNoteSchema.safeParse({ pinned: true, extra: true }).success).to.equal(false);
  });

  it("validates search and pagination inputs before querying", (): void => {
    expect(listNotesSchema.parse({ q: "  search  ", tag: "  WoRK  ", pinned: "false", page: "2", limit: "100" }))
      .to.include({ q: "search", tag: "work", pinned: false, page: 2, limit: 100 });
    expect(listNotesSchema.safeParse({ q: "x".repeat(100), limit: "100" }).success).to.equal(true);
    for (const input of [
      { q: "x".repeat(101) }, { q: ["one", "two"] }, { page: "0" }, { page: "-1" },
      { page: "1.5" }, { page: "9007199254740991", limit: "100" }, { limit: "101" },
      { limit: "0" }, { pinned: "yes" }, { sort: "invalid" }, { category: "invalid" },
      { tag: "two words" }, { unexpected: "value" }
    ]) {
      expect(listNotesSchema.safeParse(input).success).to.equal(false);
    }
  });

  it("enforces category name and palette boundaries", (): void => {
    expect(createCategorySchema.parse({ name: ` ${"a".repeat(30)} ` }).name).to.equal("a".repeat(30));
    for (const input of [
      { name: " " }, { name: "a".repeat(31) }, { name: "Valid", color: "#000000" },
      { name: "Valid", user: new mongoose.Types.ObjectId().toString() }
    ]) {
      expect(createCategorySchema.safeParse(input).success).to.equal(false);
    }
  });
});
