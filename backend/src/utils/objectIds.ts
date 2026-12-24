import mongoose from "mongoose";
import { AppError } from "./AppError.ts";

export function ownerObjectId(value: string): mongoose.Types.ObjectId {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw new AppError("Authentication required", 401, "INVALID_OWNER_ID");
  }
  return new mongoose.Types.ObjectId(value);
}

export function noteObjectId(value: string): mongoose.Types.ObjectId {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw new AppError("Note not found", 404, "INVALID_NOTE_ID");
  }
  return new mongoose.Types.ObjectId(value);
}
