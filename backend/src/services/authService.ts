import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { User, type IUser } from "../models/User.ts";
import { createDefaultCategories, ensureDefaultCategories } from "./categoryService.ts";
import type { AuthUser } from "../types/auth.ts";
import { AppError } from "../utils/AppError.ts";
import { logger } from "../utils/logger.ts";
import type { LoginInput, RegisterInput } from "../validation/authSchemas.ts";

export function publicUser(user: IUser & { _id: mongoose.Types.ObjectId }): AuthUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    location: user.location ?? "",
    avatar: user.avatar ?? null,
    createdAt: user.createdAt,
    settings: {
      autosave: user.settings?.autosave ?? false,
      defaultCategory: user.settings?.defaultCategory?.toString() ?? null
    }
  };
}

export async function registerUser(input: RegisterInput): Promise<AuthUser> {
  const password = await bcrypt.hash(input.password, 12);
  const session = await mongoose.startSession();
  try {
    const registered = await session.withTransaction(async (): Promise<AuthUser> => {
      const user = new User({ name: input.name, email: input.email, password, termsAcceptedAt: new Date() });
      await user.save({ session });
      await createDefaultCategories(user._id, session);
      return publicUser(user);
    });
    if (!registered) {
      throw new Error("Registration transaction did not complete");
    }
    logger.info("User registered");
    return registered;
  } catch (error: unknown) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000 && error.keyPattern?.email) {
      throw new AppError("Email is already registered", 409, "EMAIL_IN_USE");
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function loginUser(input: LoginInput): Promise<AuthUser> {
  const user = await User.findOne({ email: input.email }).select("+password");
  if (!user) {
    await bcrypt.hash(input.password, 12);
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  if (!(await bcrypt.compare(input.password, user.password))) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  await ensureDefaultCategories(user._id);
  logger.info("User logged in");
  return publicUser(user);
}

export async function findAuthUser(id: string): Promise<AuthUser | null> {
  const user = await User.findById(id);
  if (!user) {
    return null;
  }
  await ensureDefaultCategories(user._id);
  return publicUser(user);
}
