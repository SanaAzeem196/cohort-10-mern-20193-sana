import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().max(254).email("Enter a valid email address.");
const passwordSchema = z.string().min(8, "Password must be at least 8 characters.").refine(
  (password: string): boolean => new TextEncoder().encode(password).length <= 72,
  "Password must not exceed 72 bytes."
);

export const loginSchema = z.object({ email: emailSchema, password: passwordSchema });
export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Name must not exceed 100 characters.")
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;

export const authUserSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email()
});

export type AuthUser = z.infer<typeof authUserSchema>;
