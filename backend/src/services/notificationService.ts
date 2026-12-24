import { Note } from "../models/Note.ts";
import { ownerObjectId } from "../utils/objectIds.ts";
import { DAY_MS, daysRemaining } from "../utils/trashRetention.ts";

export interface NotificationItem {
  id: string;
  title: string;
  daysRemaining: number;
}

export async function listNotifications(ownerId: string, now: Date): Promise<{
  notifications: NotificationItem[];
  count: number;
}> {
  const timestamp = now.getTime();
  const notes = await Note.find({
    user: ownerObjectId(ownerId),
    deletedAt: { $ne: null },
    purgeAt: { $gte: now, $lte: new Date(timestamp + 3 * DAY_MS) }
  }).select("_id title purgeAt").sort({ purgeAt: 1, _id: 1 }).lean();
  const notifications = notes.map((note): NotificationItem => ({
    id: note._id.toString(),
    title: note.title,
    daysRemaining: daysRemaining(note.purgeAt, timestamp)
  }));
  return { notifications, count: notifications.length };
}
