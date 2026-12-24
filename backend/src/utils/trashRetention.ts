export const DAY_MS = 24 * 60 * 60 * 1000;

export function daysRemaining(purgeAt: Date | null, now: number): number {
  if (!purgeAt || !Number.isFinite(purgeAt.getTime())) {
    throw new Error("A trashed note has an invalid purge date");
  }
  return Math.max(0, Math.ceil((purgeAt.getTime() - now) / DAY_MS));
}
