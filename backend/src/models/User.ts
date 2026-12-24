import { model, Schema } from "mongoose";

export interface IUser {
  name: string;
  email: string;
  password: string;
  termsAcceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
    password: { type: String, required: true, select: false },
    termsAcceptedAt: { type: Date }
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
