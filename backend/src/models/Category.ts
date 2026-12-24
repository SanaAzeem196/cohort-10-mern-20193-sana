import { model, Schema, Types } from "mongoose";

export const CATEGORY_COLORS = ["#2C533E", "#5A8367", "#738E79", "#8B795D"] as const;
export type CategoryColor = typeof CATEGORY_COLORS[number];

export interface ICategory {
  user: Types.ObjectId;
  name: string;
  color: CategoryColor;
}

const categorySchema = new Schema<ICategory>({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 30 },
  color: { type: String, required: true, enum: CATEGORY_COLORS }
});

categorySchema.index({ user: 1, name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export const Category = model<ICategory>("Category", categorySchema);
