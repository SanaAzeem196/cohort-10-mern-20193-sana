import axios from "axios";
import { z } from "zod";
import { authUserSchema } from "../types/auth";
import type { AuthUser, LoginInput, RegisterInput } from "../types/auth";

const api = axios.create({ baseURL: "/api", withCredentials: true, timeout: 10000 });
const userResponseSchema = z.object({ success: z.literal(true), data: authUserSchema });
const logoutResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ message: z.string() })
});

export class AuthServiceError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "AuthServiceError";
  }
}

function toAuthError(error: unknown): AuthServiceError {
  if (error instanceof AuthServiceError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return new AuthServiceError("Cannot reach the server. Please try again.");
    }
    if (error.response.status === 401) {
      return new AuthServiceError("Invalid credentials or session expired.");
    }
    if (error.response.status === 409) {
      return new AuthServiceError("An account with this email already exists.");
    }
    if (error.response.status === 429) {
      return new AuthServiceError("Too many attempts. Please try again later.");
    }
    if (error.response.status === 400) {
      return new AuthServiceError("Please check your information and try again.");
    }
  }
  return new AuthServiceError("Something went wrong. Please try again.");
}

function parseUserResponse(data: unknown): AuthUser {
  const result = userResponseSchema.safeParse(data);
  if (!result.success) {
    throw new AuthServiceError("The server returned an invalid response.");
  }
  return result.data.data;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await api.get<unknown>("/auth/me");
    return parseUserResponse(response.data);
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      return null;
    }
    throw toAuthError(error);
  }
}

export async function login(input: LoginInput): Promise<AuthUser> {
  try {
    const response = await api.post<unknown>("/auth/login", input);
    return parseUserResponse(response.data);
  } catch (error: unknown) {
    throw toAuthError(error);
  }
}

export async function register(input: RegisterInput): Promise<AuthUser> {
  try {
    const response = await api.post<unknown>("/auth/register", input);
    return parseUserResponse(response.data);
  } catch (error: unknown) {
    throw toAuthError(error);
  }
}

export async function logout(): Promise<void> {
  try {
    const response = await api.post<unknown>("/auth/logout");
    if (!logoutResponseSchema.safeParse(response.data).success) {
      throw new AuthServiceError("The server returned an invalid response.");
    }
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      return;
    }
    throw toAuthError(error);
  }
}
