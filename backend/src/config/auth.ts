import { Buffer } from "node:buffer";

export interface AuthConfig {
  secret: string;
  expiresInSeconds: number;
  secureCookies: boolean;
}

export function readAuthConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const secret = env.JWT_SECRET;
  const expiry = env.JWT_EXPIRES_IN;
  if (env.NODE_ENV && !["development", "test", "production"].includes(env.NODE_ENV)) {
    throw new Error("NODE_ENV must be development, test, or production");
  }
  const match = expiry?.match(/^([1-9]\d*)([mhd])$/);
  if (!secret || Buffer.byteLength(secret, "utf8") < 32 || !match) {
    throw new Error("Set JWT_SECRET to at least 32 bytes and JWT_EXPIRES_IN to a duration such as 1d");
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const multiplier = unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  const expiresInSeconds = amount * multiplier;
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds > 7 * 86400) {
    throw new Error("JWT_EXPIRES_IN must not exceed 7 days");
  }

  return { secret, expiresInSeconds, secureCookies: env.NODE_ENV === "production" };
}
