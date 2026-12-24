import type { RequestHandler } from "express";
import { listNotifications } from "../services/notificationService.ts";
import { authenticatedOwnerId } from "../utils/authenticatedOwnerId.ts";

export const listNotificationsController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const notifications = await listNotifications(authenticatedOwnerId(req), new Date());
    res.status(200).json({ success: true, data: notifications });
  } catch (error: unknown) {
    next(error);
  }
};
