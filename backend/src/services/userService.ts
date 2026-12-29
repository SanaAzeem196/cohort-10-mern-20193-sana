import bcrypt from "bcryptjs";
import { Category } from "../models/Category.ts";
import { Note } from "../models/Note.ts";
import { User, type IUser } from "../models/User.ts";
import type { AuthUser } from "../types/auth.ts";
import { AppError } from "../utils/AppError.ts";
import { logger } from "../utils/logger.ts";
import { ownerObjectId } from "../utils/objectIds.ts";
import type { UpdateProfileInput } from "../validation/userSchemas.ts";
import { publicUser } from "./authService.ts";
import { ownedCategoryId } from "./categoryService.ts";
import { listTags } from "./noteService.ts";

export async function updateProfile(ownerId: string, input: UpdateProfileInput): Promise<AuthUser> {
  const owner = ownerObjectId(ownerId);
  const update: Record<string, string | boolean | IUser["settings"]["defaultCategory"]> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.phone !== undefined) update.phone = input.phone;
  if (input.location !== undefined) update.location = input.location;
  if (input.settings?.autosave !== undefined) update["settings.autosave"] = input.settings.autosave;
  if (input.settings?.defaultCategory !== undefined) {
    update["settings.defaultCategory"] = await ownedCategoryId(owner, input.settings.defaultCategory);
  }
  const user = await User.findByIdAndUpdate(owner, { $set: update }, { returnDocument: "after", runValidators: true });
  if (!user) throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  logger.info("Profile updated");
  return publicUser(user);
}

export async function profileStats(ownerId: string): Promise<{
  totalNotes: number; pinnedNotes: number; categories: number; tags: number; trashNotes: number;
}> {
  const user = ownerObjectId(ownerId);
  const [totalNotes, pinnedNotes, categories, tags, trashNotes] = await Promise.all([
    Note.countDocuments({ user, deletedAt: null }),
    Note.countDocuments({ user, deletedAt: null, pinned: true }),
    Category.countDocuments({ user }),
    listTags(ownerId),
    Note.countDocuments({ user, deletedAt: { $ne: null } })
  ]);
  return { totalNotes, pinnedNotes, categories, tags: tags.length, trashNotes };
}

export async function changePassword(ownerId: string, currentPassword: string, newPassword: string): Promise<void> {
  const id = ownerObjectId(ownerId);
  const user = await User.findById(id).select("+password");
  if (!user) throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new AppError("Current password is incorrect", 400, "INVALID_PASSWORD");
  }
  const password = await bcrypt.hash(newPassword, 12);
  const result = await User.updateOne({ _id: id, password: user.password }, { $set: { password } });
  if (result.matchedCount !== 1) throw new AppError("Password changed; please retry", 409, "PASSWORD_CHANGED");
  logger.info("Password changed");
}

export async function setAvatar(ownerId: string, avatar: string | null): Promise<AuthUser> {
  const user = await User.findByIdAndUpdate(ownerObjectId(ownerId), { $set: { avatar } }, { returnDocument: "after" });
  if (!user) throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  logger.info(avatar === null ? "Avatar removed" : "Avatar changed");
  return publicUser(user);
}
