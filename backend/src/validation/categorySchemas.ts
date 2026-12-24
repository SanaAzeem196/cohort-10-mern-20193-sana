import { z } from "zod";
import { CATEGORY_COLORS } from "../models/Category.ts";

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(30),
  color: z.enum(CATEGORY_COLORS).default(CATEGORY_COLORS[0])
}).strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
