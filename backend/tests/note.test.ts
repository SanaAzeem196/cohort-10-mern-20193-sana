import { expect } from "chai";
import mongoose from "mongoose";
import { Note } from "../src/models/Note.ts";
import { createNoteSchema, updateNoteSchema } from "../src/validation/noteSchemas.ts";

describe("Note model and validation", (): void => {
  it("stores an owner reference and normalizes title and update timestamps", async (): Promise<void> => {
    const ownerId = new mongoose.Types.ObjectId();
    const note = new Note({ title: "  Meeting notes  ", content: "<p>Agenda</p>", user: ownerId });
    await note.validate();

    expect(note.title).to.equal("Meeting notes");
    expect(note.user.toString()).to.equal(ownerId.toString());
    const indexes = Note.schema.indexes();
    expect(indexes.some(([fields]) => fields.user === 1 && fields.updatedAt === -1)).to.equal(true);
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
});
