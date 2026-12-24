import { Buffer } from "node:buffer";

export interface AuthConfig {
  secret: string;
  expiresInSeconds: number;
  rememberExpiresInSeconds: number;
  secureCookies: boolean;
}

function durationInSeconds(value: string | undefined, name: string): number {
  const match = value?.match(/^([1-9]\d*)([mhd])$/);
  if (!match) {
    throw new Error(`${name} must be a duration such as 30m, 12h, or 1d`);
  }
  const amount = Number(match[1]);
  const multiplier = match[2] === "m" ? 60 : match[2] === "h" ? 3600 : 86400;
  const seconds = amount * multiplier;
  if (!Number.isSafeInteger(seconds) || !Number.isSafeInteger(seconds * 1000)
    || !Number.isFinite(new Date(Date.now() + seconds * 1000).getTime())) {
    throw new Error(`${name} is too large`);
  }
  return seconds;
}

export function readAuthConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const secret = env.JWT_SECRET;
  if (env.NODE_ENV && !["development", "test", "production"].includes(env.NODE_ENV)) {
    throw new Error("NODE_ENV must be development, test, or production");
  }
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("Set JWT_SECRET to at least 32 bytes");
  }
  const expiresInSeconds = durationInSeconds(env.JWT_EXPIRES_IN, "JWT_EXPIRES_IN");
  if (expiresInSeconds > 7 * 86400) {
    throw new Error("JWT_EXPIRES_IN must not exceed 7 days");
  }
  const rememberExpiresInSeconds = durationInSeconds(
    env.JWT_REMEMBER_EXPIRES_IN ?? "30d", "JWT_REMEMBER_EXPIRES_IN"
  );
  return { secret, expiresInSeconds, rememberExpiresInSeconds, secureCookies: env.NODE_ENV === "production" };
}
