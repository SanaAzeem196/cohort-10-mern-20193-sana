import axios from "axios";
import { z } from "zod";
import { authUserSchema } from "../types/auth";
import type { AuthUser } from "../types/auth";

const api = axios.create({ baseURL: "/api", withCredentials: true, timeout: 10000 });
const userResponse = z.object({ success: z.literal(true), data: authUserSchema });
const statsResponse = z.object({
  success: z.literal(true),
  data: z.object({
    totalNotes: z.number().int().nonnegative(),
    pinnedNotes: z.number().int().nonnegative(),
    categories: z.number().int().nonnegative(),
    tags: z.number().int().nonnegative(),
    trashNotes: z.number().int().nonnegative()
  })
});
const messageResponse = z.object({ success: z.literal(true), data: z.object({ message: z.string() }) });

export type ProfileStats = z.infer<typeof statsResponse>["data"];
export interface ProfileUpdate {
  name?: string;
  phone?: string;
  location?: string;
  settings?: { autosave?: boolean; defaultCategory?: string | null };
}

export class ProfileServiceError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ProfileServiceError";
  }
}

function profileError(error: unknown, fallback: string): ProfileServiceError {
  if (error instanceof ProfileServiceError) return error;
  if (axios.isAxiosError(error)) {
    if (!error.response) return new ProfileServiceError("Cannot reach the server. Please try again.");
    if (error.response.status === 401) return new ProfileServiceError("Your session has expired. Please sign in again.");
    if (error.response.status === 429) return new ProfileServiceError("Too many attempts. Please try again later.");
  }
  return new ProfileServiceError(fallback);
}

function parseUser(data: unknown): AuthUser {
  const parsed = userResponse.safeParse(data);
  if (!parsed.success) throw new ProfileServiceError("The server returned an invalid response.");
  return parsed.data.data;
}

export async function updateProfile(input: ProfileUpdate): Promise<AuthUser> {
  try {
    const response = await api.put<unknown>("/users/me", input);
    return parseUser(response.data);
  } catch (error: unknown) {
    throw profileError(error, "Could not save your profile. Check your information and try again.");
  }
}

export async function getProfileStats(): Promise<ProfileStats> {
  try {
    const response = await api.get<unknown>("/users/me/stats");
    const parsed = statsResponse.safeParse(response.data);
    if (!parsed.success) throw new ProfileServiceError("The server returned an invalid response.");
    return parsed.data.data;
  } catch (error: unknown) {
    throw profileError(error, "Could not load note statistics.");
  }
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  try {
    const response = await api.put<unknown>("/users/me/password", { currentPassword, newPassword });
    if (!messageResponse.safeParse(response.data).success) throw new ProfileServiceError("The server returned an invalid response.");
  } catch (error: unknown) {
    throw profileError(error, "Could not change your password. Check your current password and try again.");
  }
}

export async function saveAvatar(dataUrl: string): Promise<AuthUser> {
  try {
    const response = await api.put<unknown>("/users/me/avatar", { dataUrl });
    return parseUser(response.data);
  } catch (error: unknown) {
    throw profileError(error, "Could not save your photo. Please try again.");
  }
}

export async function removeAvatar(): Promise<AuthUser> {
  try {
    const response = await api.delete<unknown>("/users/me/avatar");
    return parseUser(response.data);
  } catch (error: unknown) {
    throw profileError(error, "Could not remove your photo. Please try again.");
  }
}
