import { model, Schema, Types } from "mongoose";

export interface INote {
  title: string;
  content: string;
  contentText: string;
  pinned: boolean;
  category: Types.ObjectId | null;
  tags: string[];
  deletedAt: Date | null;
  purgeAt: Date | null;
  user: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export const NOTE_TITLE_MAX_LENGTH = 200;
export const NOTE_CONTENT_MAX_LENGTH = 300_000;
export const NOTE_VISIBLE_TEXT_MAX_LENGTH = 50_000;

const noteSchema = new Schema<INote>(
  {
    title: { type: String, required: true, trim: true, maxlength: NOTE_TITLE_MAX_LENGTH },
    content: {
      type: String,
      default: "",
      validate: { validator: (content: unknown): boolean => typeof content === "string", message: "Content must be text" }
    },
    contentText: { type: String, default: "" },
    pinned: { type: Boolean, default: false },
    category: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    tags: {
      type: [{ type: String, trim: true, lowercase: true, minlength: 1, maxlength: 30, match: /^\S+$/u }],
      default: [],
      validate: { validator: (tags: string[]): boolean => tags.length <= 10, message: "Too many tags" }
    },
    deletedAt: { type: Date, default: null },
    purgeAt: { type: Date, default: null },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true }
  },
  { timestamps: true }
);

noteSchema.index({ user: 1, updatedAt: -1 });
noteSchema.index({ user: 1, deletedAt: 1, updatedAt: -1 });
noteSchema.index({ user: 1, pinned: 1 });
noteSchema.index({ user: 1, category: 1 });
noteSchema.index({ user: 1, tags: 1 });
noteSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export const Note = model<INote>("Note", noteSchema);
