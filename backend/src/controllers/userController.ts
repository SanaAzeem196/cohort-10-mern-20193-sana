import type { RequestHandler } from "express";
import { changePassword, profileStats, setAvatar, updateProfile } from "../services/userService.ts";
import { AppError } from "../utils/AppError.ts";
import { authenticatedOwnerId } from "../utils/authenticatedOwnerId.ts";
import { avatarSchema, changePasswordSchema, updateProfileSchema } from "../validation/userSchemas.ts";

export const updateProfileController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const result = updateProfileSchema.safeParse(req.body);
    if (!result.success) throw new AppError("Invalid profile data", 400, "VALIDATION_ERROR");
    const user = await updateProfile(authenticatedOwnerId(req), result.data);
    res.status(200).json({ success: true, data: user });
  } catch (error: unknown) {
    next(error);
  }
};

export const profileStatsController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const stats = await profileStats(authenticatedOwnerId(req));
    res.status(200).json({ success: true, data: stats });
  } catch (error: unknown) {
    next(error);
  }
};

export const changePasswordController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const result = changePasswordSchema.safeParse(req.body);
    if (!result.success) throw new AppError("Invalid password data", 400, "VALIDATION_ERROR");
    await changePassword(authenticatedOwnerId(req), result.data.currentPassword, result.data.newPassword);
    res.status(200).json({ success: true, data: { message: "Password changed" } });
  } catch (error: unknown) {
    next(error);
  }
};

export const setAvatarController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const result = avatarSchema.safeParse(req.body);
    if (!result.success) throw new AppError("Invalid avatar data", 400, "VALIDATION_ERROR");
    const user = await setAvatar(authenticatedOwnerId(req), result.data.dataUrl);
    res.status(200).json({ success: true, data: user });
  } catch (error: unknown) {
    next(error);
  }
};

export const removeAvatarController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const user = await setAvatar(authenticatedOwnerId(req), null);
    res.status(200).json({ success: true, data: user });
  } catch (error: unknown) {
    next(error);
  }
};
