import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { User } from "../models/User.ts";
import type { AuthUser } from "../types/auth.ts";
import { AppError } from "../utils/AppError.ts";
import type { LoginInput, RegisterInput } from "../validation/authSchemas.ts";

function publicUser(user: { _id: mongoose.Types.ObjectId; name: string; email: string }): AuthUser {
  return { id: user._id.toString(), name: user.name, email: user.email };
}

export async function registerUser(input: RegisterInput): Promise<AuthUser> {
  const password = await bcrypt.hash(input.password, 12);
  try {
    const user = await User.create({ name: input.name, email: input.email, password, termsAcceptedAt: new Date() });
    return publicUser(user);
  } catch (error: unknown) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000 && error.keyPattern?.email) {
      throw new AppError("Email is already registered", 409, "EMAIL_IN_USE");
    }
    throw error;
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
  return publicUser(user);
}

export async function findAuthUser(id: string): Promise<AuthUser | null> {
  const user = await User.findById(id);
  return user ? publicUser(user) : null;
}
