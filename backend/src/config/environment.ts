import { fileURLToPath } from "node:url";
import { config, populate } from "dotenv";

export class EnvironmentConfigError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "EnvironmentConfigError";
  }
}

export function loadEnvironment(environment: NodeJS.ProcessEnv = process.env): void {
  const path = fileURLToPath(new URL("../../.env", import.meta.url));
  const result = config({ path, processEnv: {}, quiet: true });
  if (result.error || !result.parsed) {
    throw new EnvironmentConfigError("Cannot read backend/.env; ensure it exists and is readable");
  }
  if (!result.parsed.MONGODB_URI) {
    throw new EnvironmentConfigError("Set MONGODB_URI in backend/.env");
  }

  for (const key of ["MONGODB_URI", "MONGODB_URI_TEST"] as const) {
    const inherited = environment[key];
    const fileValue = result.parsed[key];
    if (inherited !== undefined && fileValue !== undefined && inherited !== fileValue) {
      throw new EnvironmentConfigError(`${key} conflicts with backend/.env; remove the inherited setting`);
    }
  }
  populate(environment, result.parsed);
}
