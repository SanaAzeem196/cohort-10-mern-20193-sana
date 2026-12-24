import { model, Schema, Types } from "mongoose";

export interface IUserSettings {
  autosave: boolean;
  defaultCategory: Types.ObjectId | null;
}

export interface IUser {
  name: string;
  email: string;
  password: string;
  termsAcceptedAt?: Date;
  phone: string;
  location: string;
  avatar: string | null;
  settings: IUserSettings;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
    password: { type: String, required: true, select: false },
    termsAcceptedAt: { type: Date },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    location: { type: String, trim: true, maxlength: 100, default: "" },
    avatar: { type: String, default: null },
    settings: {
      autosave: { type: Boolean, default: false },
      defaultCategory: { type: Schema.Types.ObjectId, ref: "Category", default: null }
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_document, { password: _password, ...user }) => user
    },
    toObject: {
      transform: (_document, { password: _password, ...user }) => user
    }
  }
);

export const User = model<IUser>("User", userSchema);
