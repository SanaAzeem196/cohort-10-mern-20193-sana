import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "chai";
import { EnvironmentConfigError, loadEnvironment } from "../src/config/environment.ts";

describe("Backend environment loading", (): void => {
  it("loads the same backend file from the repository root and backend folder", (): void => {
    const originalDirectory = process.cwd();
    const backendDirectory = fileURLToPath(new URL("..", import.meta.url));
    try {
      const fromRoot: NodeJS.ProcessEnv = {};
      process.chdir(resolve(backendDirectory, ".."));
      loadEnvironment(fromRoot);
      const fromBackend: NodeJS.ProcessEnv = {};
      process.chdir(backendDirectory);
      loadEnvironment(fromBackend);
      expect(Boolean(fromRoot.MONGODB_URI)).to.equal(true);
      expect(fromRoot.MONGODB_URI === fromBackend.MONGODB_URI).to.equal(true);
      expect(fromRoot.MONGODB_URI_TEST === fromBackend.MONGODB_URI_TEST).to.equal(true);
    } finally {
      process.chdir(originalDirectory);
    }
  });

  it("rejects conflicting inherited database URIs", (): void => {
    for (const key of ["MONGODB_URI", "MONGODB_URI_TEST"] as const) {
      expect(() => loadEnvironment({ [key]: "conflicting-value" }))
        .to.throw(EnvironmentConfigError, `${key} conflicts with backend/.env`);
    }
  });

  it("allows matching database URIs and preserves other inherited settings", (): void => {
    const fileEnvironment: NodeJS.ProcessEnv = {};
    loadEnvironment(fileEnvironment);
    const inherited: NodeJS.ProcessEnv = { MONGODB_URI: fileEnvironment.MONGODB_URI, PORT: "12345" };
    loadEnvironment(inherited);
    expect(inherited.MONGODB_URI === fileEnvironment.MONGODB_URI).to.equal(true);
    expect(inherited.PORT).to.equal("12345");
  });
});
