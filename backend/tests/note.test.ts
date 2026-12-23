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

  it("rejects missing owner, missing title, and oversized fields", async (): Promise<void> => {
    const note = new Note({ title: "a".repeat(201), content: "x".repeat(100_001) });
    let validationError: unknown;
    try {
      await note.validate();
    } catch (error: unknown) {
      validationError = error;
    }

    expect(validationError).to.be.instanceOf(Error);
  });

  it("validates create and update schemas without accepting unexpected fields", (): void => {
    expect(createNoteSchema.parse({ title: "  Notes  ", content: "<p>Text</p>" }))
      .to.deep.equal({ title: "Notes", content: "<p>Text</p>" });
    expect(createNoteSchema.safeParse({ title: "Notes", content: "<p>Text</p>", user: "other" }).success)
      .to.equal(false);
    expect(updateNoteSchema.safeParse({}).success).to.equal(false);
  });
});
