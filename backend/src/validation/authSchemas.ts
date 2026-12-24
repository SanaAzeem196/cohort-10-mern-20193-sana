import { Buffer } from "node:buffer";
import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().max(254).email();
export const passwordSchema = z.string().min(8).refine(
  (password: string): boolean => Buffer.byteLength(password, "utf8") <= 72,
  { message: "Password must not exceed 72 bytes" }
);

export const registerSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true)
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  rememberMe: z.boolean().optional()
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
