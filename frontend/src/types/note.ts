import { z } from "zod";

export const noteSchema = z.object({
  _id: z.string().min(1),
  title: z.string().min(1),
  content: z.string(),
  user: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string()
});

export type Note = z.infer<typeof noteSchema>;
