import type { RequestHandler } from "express";
import { createCategory, listCategories } from "../services/categoryService.ts";
import { listTags } from "../services/noteService.ts";
import { AppError } from "../utils/AppError.ts";
import { authenticatedOwnerId } from "../utils/authenticatedOwnerId.ts";
import { createCategorySchema } from "../validation/categorySchemas.ts";

export const listCategoriesController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const categories = await listCategories(authenticatedOwnerId(req));
    res.status(200).json({ success: true, data: categories });
  } catch (error: unknown) {
    next(error);
  }
};

export const createCategoryController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const result = createCategorySchema.safeParse(req.body);
    if (!result.success) {
      throw new AppError("Invalid category data", 400, "VALIDATION_ERROR");
    }
    const category = await createCategory(authenticatedOwnerId(req), result.data);
    res.status(201).json({ success: true, data: category });
  } catch (error: unknown) {
    next(error);
  }
};

export const listTagsController: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const tags = await listTags(authenticatedOwnerId(req));
    res.status(200).json({ success: true, data: tags });
  } catch (error: unknown) {
    next(error);
  }
};
