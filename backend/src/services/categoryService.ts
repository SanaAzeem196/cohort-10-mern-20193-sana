import mongoose, { type ClientSession } from "mongoose";
import { Category, CATEGORY_COLORS } from "../models/Category.ts";
import type { ICategory } from "../models/Category.ts";
import type { HydratedDocument } from "mongoose";
import type { CreateCategoryInput } from "../validation/categorySchemas.ts";
import { AppError } from "../utils/AppError.ts";
import { logger } from "../utils/logger.ts";
import { ownerObjectId } from "../utils/objectIds.ts";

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

export async function listCategories(ownerId: string): Promise<HydratedDocument<ICategory>[]> {
  return Category.find({ user: ownerObjectId(ownerId) }).sort({ name: 1 }).collation({ locale: "en", strength: 2 });
}

export async function createCategory(ownerId: string, input: CreateCategoryInput): Promise<HydratedDocument<ICategory>> {
  try {
    const category = await Category.create({ user: ownerObjectId(ownerId), ...input });
    logger.info("Category created");
    return category;
  } catch (error: unknown) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000 && error.keyPattern?.user && error.keyPattern?.name) {
      throw new AppError("Category name already exists", 409, "CATEGORY_NAME_IN_USE");
    }
    throw error;
  }
}

export async function ownedCategoryId(
  user: mongoose.Types.ObjectId,
  category: string | null
): Promise<mongoose.Types.ObjectId | null> {
  if (category === null) {
    return null;
  }
  const id = new mongoose.Types.ObjectId(category);
  if (!(await Category.exists({ _id: id, user }))) {
    throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  }
  return id;
}
