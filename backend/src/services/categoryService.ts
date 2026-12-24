import mongoose, { type ClientSession } from "mongoose";
import { Category, CATEGORY_COLORS } from "../models/Category.ts";

const defaultCategories = [
  { name: "Personal", color: CATEGORY_COLORS[0] },
  { name: "Work", color: CATEGORY_COLORS[1] },
  { name: "Ideas", color: CATEGORY_COLORS[2] },
  { name: "Study", color: CATEGORY_COLORS[3] }
];

export async function createDefaultCategories(user: mongoose.Types.ObjectId, session: ClientSession): Promise<void> {
  await Category.insertMany(defaultCategories.map((category) => ({ ...category, user })), { session });
}

export async function ensureDefaultCategories(user: mongoose.Types.ObjectId): Promise<void> {
  if (await Category.exists({ user })) {
    return;
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async (): Promise<void> => {
      if (!(await Category.exists({ user }).session(session))) {
        await createDefaultCategories(user, session);
      }
    });
  } finally {
    await session.endSession();
  }
}
