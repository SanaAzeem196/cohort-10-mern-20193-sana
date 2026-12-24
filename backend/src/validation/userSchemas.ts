import { Buffer } from "node:buffer";
import { z } from "zod";
import { passwordSchema } from "./authSchemas.ts";
import { objectIdSchema } from "./noteSchemas.ts";

export const updateProfileSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  location: z.string().trim().max(100).optional(),
  settings: z.strictObject({
    autosave: z.boolean().optional(),
    defaultCategory: objectIdSchema.nullable().optional()
  }).refine((settings) => Object.keys(settings).length > 0).optional()
}).refine((input) => Object.keys(input).length > 0);

export const changePasswordSchema = z.strictObject({
  currentPassword: passwordSchema,
  newPassword: passwordSchema
});

function isValidAvatar(dataUrl: string): boolean {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) return false;
  const [, type, encoded] = match;
  if (!encoded) return false;
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length === 0 || bytes.length > 150 * 1024 || bytes.toString("base64") !== encoded) return false;
  if (type === "jpeg") return bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (type === "png") return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

export const avatarSchema = z.strictObject({
  dataUrl: z.string().max(205_000).refine(isValidAvatar, "Invalid avatar")
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
