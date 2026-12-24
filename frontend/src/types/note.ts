import { z } from "zod";

export const noteSchema = z.object({
  _id: z.string().min(1),
  title: z.string().min(1),
  content: z.string(),
  contentText: z.string().optional(),
  pinned: z.boolean().optional(),
  category: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  user: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string()
});

export type Note = z.infer<typeof noteSchema>;
