import { model, Schema, Types } from "mongoose";

export interface INote {
  title: string;
  content: string;
  user: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export const NOTE_TITLE_MAX_LENGTH = 200;
export const NOTE_CONTENT_MAX_LENGTH = 100_000;

const noteSchema = new Schema<INote>(
  {
    title: { type: String, required: true, trim: true, maxlength: NOTE_TITLE_MAX_LENGTH },
    content: { type: String, required: true, maxlength: NOTE_CONTENT_MAX_LENGTH },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true }
  },
  { timestamps: true }
);

noteSchema.index({ user: 1, updatedAt: -1 });

export const Note = model<INote>("Note", noteSchema);
